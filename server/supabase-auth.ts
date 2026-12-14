import { readAppSecret } from "@agent-native/core";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { createError, deleteCookie, getCookie, getRequestHeader, setCookie } from "h3";
import type { H3Event } from "h3";
import { getForwardedRequestOrigin, readDeployCredentialEnv } from "@agent-native/core/server";
import { z } from "zod";

export const accountSignupFields = z.object({
  email: z.string().trim().toLowerCase().max(254).email(),
  password: z.string().min(8).max(128).regex(/\p{Lu}/u).regex(/\p{Ll}/u).regex(/\p{N}/u).regex(/[^\p{L}\p{N}\s]/u),
});

const SESSION_COOKIE = "cbdb_supabase_session";
const SESSION_COOKIE_MAX_AGE = 60 * 60 * 24 * 7;

function configuredHost(value: string | undefined) {
  if (!value) return null;
  try {
    return new URL(value).hostname;
  } catch {
    return "invalid-url";
  }
}

const startupSupabaseUrl = readDeployCredentialEnv("SUPABASE_URL");
const startupPublishableKey = readDeployCredentialEnv("SUPABASE_PUBLISHABLE_KEY");
const startupBetterAuthSecret = readDeployCredentialEnv("BETTER_AUTH_SECRET");
const startupDatabaseUrl = process.env.DATABASE_URL;
const relevantEnvironmentKeys = Object.entries(process.env)
  .filter(([name]) => /DATABASE|DB_URL|POSTGRES|NEON|SUPABASE|PGLITE/i.test(name))
  .map(([name, value]) => `${name}=${value?.trim() ? "set" : "empty"}`)
  .sort();

console.info("[supabase-auth] Startup configuration", {
  SUPABASE_URL: startupSupabaseUrl ? "set" : "missing",
  SUPABASE_URL_HOST: configuredHost(startupSupabaseUrl),
  SUPABASE_PUBLISHABLE_KEY: startupPublishableKey ? "set" : "missing",
  BETTER_AUTH_SECRET: startupBetterAuthSecret ? "set" : "missing",
  DATABASE_URL: startupDatabaseUrl ? "set" : "missing",
  DATABASE_URL_HOST: configuredHost(startupDatabaseUrl),
  RELEVANT_ENVIRONMENT_KEYS: relevantEnvironmentKeys,
});

type SupabaseTokens = {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
};

type SupabaseUser = {
  id: string;
  email: string;
  email_confirmed_at?: string | null;
  user_metadata?: Record<string, unknown>;
};

type SupabaseConfig = { url: string; publishableKey: string; signingSecret: string };

export function normalizeSupabaseProjectUrl(value: string) {
  try {
    const parsedUrl = new URL(value.trim());
    if (parsedUrl.protocol !== "https:" || !parsedUrl.hostname.endsWith(".supabase.co") || parsedUrl.pathname !== "/" || parsedUrl.search || parsedUrl.hash) return null;
    return parsedUrl.origin;
  } catch {
    return null;
  }
}

export function isSupabasePublishableKey(value: string) {
  if (/^sb_publishable_[A-Za-z0-9_-]{8,512}$/.test(value)) return true;
  try {
    const payload = value.split(".")[1];
    if (!payload) return false;
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")).role === "anon";
  } catch {
    return false;
  }
}

async function getSupabaseAuthConfig(): Promise<Omit<SupabaseConfig, "signingSecret"> | null> {
  const urlValue = readDeployCredentialEnv("SUPABASE_URL");
  const publishableKey = readDeployCredentialEnv("SUPABASE_PUBLISHABLE_KEY");
  if (!urlValue || !publishableKey) return null;

  const url = normalizeSupabaseProjectUrl(urlValue);
  if (!url || !isSupabasePublishableKey(publishableKey)) throw new Error("La configuración de Supabase Auth no es válida.");
  return { url, publishableKey };
}

async function getSupabaseConfig(): Promise<SupabaseConfig | null> {
  const authConfig = await getSupabaseAuthConfig();
  const signingSecret = readDeployCredentialEnv("BETTER_AUTH_SECRET");
  if (!authConfig || !signingSecret) return null;
  return { ...authConfig, signingSecret };
}

function sessionEncryptionKey(secret: string) {
  return createHash("sha256").update(secret).digest();
}

function encodeSession(tokens: SupabaseTokens, secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", sessionEncryptionKey(secret), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(tokens)), cipher.final()]);
  return [iv, encrypted, cipher.getAuthTag()].map((part) => part.toString("base64url")).join(".");
}

function decodeSession(value: string | undefined, secret: string): SupabaseTokens | null {
  if (!value || value.length > 8192) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;

  try {
    const [iv, encrypted, authTag] = parts.map((part) => Buffer.from(part, "base64url"));
    if (iv.length !== 12 || authTag.length !== 16) return null;
    const decipher = createDecipheriv("aes-256-gcm", sessionEncryptionKey(secret), iv);
    decipher.setAuthTag(authTag);
    const payload = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
    const parsed = JSON.parse(payload) as Partial<SupabaseTokens>;
    if (
      typeof parsed.accessToken !== "string" ||
      typeof parsed.refreshToken !== "string" ||
      typeof parsed.expiresAt !== "number" ||
      !Number.isFinite(parsed.expiresAt)
    ) return null;
    return parsed as SupabaseTokens;
  } catch {
    return null;
  }
}

function setSessionCookie(event: H3Event, tokens: SupabaseTokens, secret: string) {
  const maxAge = SESSION_COOKIE_MAX_AGE;
  console.info("[supabase-auth] Session cookie issued", { secure: true, sameSite: "none" });
  setCookie(event, SESSION_COOKIE, encodeSession(tokens, secret), {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    path: "/",
    maxAge,
  });
}

export function clearSupabaseSessionCookie(event: H3Event) {
  deleteCookie(event, SESSION_COOKIE, { path: "/", httpOnly: true, secure: true, sameSite: "none" });
}

export function isSameOriginAuthRequest(event: H3Event) {
  const fetchSite = getRequestHeader(event, "sec-fetch-site");
  if (typeof fetchSite === "string") return fetchSite === "same-origin";

  const requestOrigin = getRequestHeader(event, "origin");
  if (typeof requestOrigin !== "string") return false;
  try {
    return new URL(requestOrigin).origin === getForwardedRequestOrigin(event);
  } catch {
    return false;
  }
}

async function requestSupabase(config: Omit<SupabaseConfig, "signingSecret">, path: string, init: RequestInit) {
  try {
    return await fetch(`${config.url}/auth/v1/${path}`, {
      ...init,
      headers: {
        apikey: config.publishableKey,
        "Content-Type": "application/json",
        ...init.headers,
      },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw sessionUnavailable();
  }
}

function tokensFromResponse(value: unknown): SupabaseTokens | null {
  if (!value || typeof value !== "object") return null;
  const response = value as Record<string, unknown>;
  if (
    typeof response.access_token !== "string" ||
    typeof response.refresh_token !== "string" ||
    typeof response.expires_in !== "number" ||
    !Number.isFinite(response.expires_in)
  ) return null;
  return {
    accessToken: response.access_token,
    refreshToken: response.refresh_token,
    expiresAt: Math.floor(Date.now() / 1000) + response.expires_in,
  };
}

export async function signInWithSupabase(event: H3Event, email: string, password: string) {
  const config = await getSupabaseConfig();
  if (!config) throw new Error("Supabase Auth is not configured.");
  const response = await requestSupabase(
    config,
    "token?grant_type=password",
    { method: "POST", body: JSON.stringify({ email, password }) },
  );
  if (!response.ok) {
    const errorPayload = await response.json().catch(() => null) as Record<string, unknown> | null;
    const errorCode = typeof errorPayload?.code === "string"
      ? errorPayload.code
      : typeof errorPayload?.error_code === "string"
        ? errorPayload.error_code
        : "unknown";
    return { ok: false as const, status: response.status, errorCode };
  }

  const payload = await response.json().catch(() => null);
  const tokens = tokensFromResponse(payload);
  if (!tokens) return { ok: false as const, status: 502 };
  setSessionCookie(event, tokens, config.signingSecret);
  return { ok: true as const };
}

export async function signUpWithSupabase(email: string, password: string) {
  const config = await getSupabaseAuthConfig();
  if (!config) throw new Error("Supabase Auth is not configured.");
  const redirect = encodeURIComponent("https://entorno-de-control-b-taca.vercel.app/sign-in");
  const response = await requestSupabase(config, `signup?redirect_to=${redirect}`, {
    method: "POST", body: JSON.stringify({ email, password }),
  });
  if (response.ok) return { ok: true as const };
  const error = await response.json().catch(() => null);
  return { ok: false as const, status: response.status, errorCode: error?.code ?? error?.error_code };
}

export async function requestSupabasePasswordRecovery(email: string) {
  const config = await getSupabaseAuthConfig();
  if (!config) throw new Error("Supabase Auth is not configured.");
  const redirectTo = "https://entorno-de-control-b-taca.vercel.app/sign-in?recovery=1";
  const response = await requestSupabase(
    config,
    `recover?redirect_to=${encodeURIComponent(redirectTo)}`,
    { method: "POST", body: JSON.stringify({ email }) },
  );
  return { ok: response.ok, status: response.status };
}

export async function updateSupabasePassword(accessToken: string, password: string) {
  const config = await getSupabaseAuthConfig();
  if (!config) throw new Error("Supabase Auth is not configured.");
  const response = await requestSupabase(config, "user", {
    method: "PUT",
    headers: { Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ password }),
  });
  return { ok: response.ok, status: response.status };
}

const sessionRejectionCodes = new Set([
  "refresh_token_not_found", "refresh_token_already_used", "session_not_found", "session_expired", "user_not_found", "user_banned",
]);
const refreshes = new Map<string, Promise<SupabaseTokens | null>>();

function sessionUnavailable() {
  return createError({ statusCode: 503, statusMessage: "No se pudo comprobar la sesión temporalmente." });
}

function refreshSupabaseSession(tokens: SupabaseTokens, config: SupabaseConfig) {
  const key = createHash("sha256").update(config.url).update("\0").update(tokens.refreshToken).digest("hex");
  const existing = refreshes.get(key);
  if (existing) return existing;

  const refresh = (async () => {
    const response = await requestSupabase(config, "token?grant_type=refresh_token", {
      method: "POST",
      body: JSON.stringify({ refresh_token: tokens.refreshToken }),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      if ([400, 401, 403].includes(response.status) && sessionRejectionCodes.has(payload?.code ?? payload?.error_code)) return null;
      throw sessionUnavailable();
    }
    const refreshed = tokensFromResponse(payload);
    if (!refreshed) throw sessionUnavailable();
    return refreshed;
  })().finally(() => refreshes.delete(key));
  refreshes.set(key, refresh);
  return refresh;
}

async function fetchSupabaseUser(accessToken: string, config: SupabaseConfig) {
  return requestSupabase(config, "user", {
    method: "GET",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}

const requestSessions = new WeakMap<H3Event, ReturnType<typeof resolveSupabaseSession>>();

export function getSupabaseSession(event: H3Event) {
  const existing = requestSessions.get(event);
  if (existing) return existing;
  const session = resolveSupabaseSession(event);
  requestSessions.set(event, session);
  return session;
}

async function resolveSupabaseSession(event: H3Event) {
  const sessionCookie = getCookie(event, SESSION_COOKIE);
  if (event.url.pathname === "/portal" || event.url.pathname === "/_agent-native/auth/session") {
    console.info("[supabase-auth] Session check", { path: event.url.pathname, cookiePresent: Boolean(sessionCookie) });
  }
  if (!sessionCookie) {
    if (event.url.pathname === "/portal") console.warn("[supabase-auth] Portal request missing session cookie");
    return null;
  }
  const config = await getSupabaseConfig();
  if (!config) throw sessionUnavailable();
  const tokens = decodeSession(sessionCookie, config.signingSecret);
  if (!tokens) return null;

  let response = tokens.expiresAt <= Math.floor(Date.now() / 1000) + 30
    ? null
    : await fetchSupabaseUser(tokens.accessToken, config);
  if (!response || response.status === 401) {
    const refreshed = await refreshSupabaseSession(tokens, config);
    if (!refreshed) return null;
    setSessionCookie(event, refreshed, config.signingSecret);
    response = await fetchSupabaseUser(refreshed.accessToken, config);
  }

  const user = await response.json().catch(() => null);
  if (!response.ok) {
    // A late rejection must not overwrite a cookie already renewed by a parallel request.
    if ([400, 401, 403].includes(response.status) && sessionRejectionCodes.has(user?.code ?? user?.error_code)) return null;
    throw sessionUnavailable();
  }
  if (!user || typeof user.id !== "string" || typeof user.email !== "string") throw sessionUnavailable();
  const verifiedUser: SupabaseUser = user;

  const metadataName = verifiedUser.user_metadata?.full_name ?? verifiedUser.user_metadata?.name;
  return {
    email: verifiedUser.email,
    userId: verifiedUser.id,
    authUserId: verifiedUser.id,
    ...(typeof metadataName === "string" ? { name: metadataName } : {}),
    emailVerified: Boolean(verifiedUser.email_confirmed_at),
  };
}

export async function revokeSupabaseSession(event: H3Event) {
  let config: SupabaseConfig | null = null;
  try {
    config = await getSupabaseConfig();
  } catch {
    clearSupabaseSessionCookie(event);
    return;
  }
  const tokens = config ? decodeSession(getCookie(event, SESSION_COOKIE), config.signingSecret) : null;
  clearSupabaseSessionCookie(event);
  if (!config || !tokens) return;

  await requestSupabase(config, "logout?scope=local", {
    method: "POST",
    headers: { Authorization: `Bearer ${tokens.accessToken}` },
  }).catch(() => null);
}
