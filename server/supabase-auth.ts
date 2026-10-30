import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { deleteCookie, getCookie, getRequestHeader, setCookie } from "h3";
import type { H3Event } from "h3";
import { getForwardedRequestOrigin } from "@agent-native/core/server";

const SESSION_COOKIE = "cbdb_supabase_session";
const SESSION_COOKIE_MAX_AGE = 60 * 60 * 24 * 7;

type SupabaseTokens = {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
};

type SupabaseUser = {
  id: string;
  email: string;
  email_confirmed_at?: string | null;
  confirmed_at?: string | null;
  user_metadata?: Record<string, unknown>;
};

function getSupabaseConfig() {
  const rawUrl = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  const signingSecret = process.env.BETTER_AUTH_SECRET;
  if (!rawUrl || !publishableKey || !signingSecret) {
    throw new Error("Supabase Auth is not configured.");
  }

  const parsedUrl = new URL(rawUrl);
  if (parsedUrl.protocol !== "https:" || parsedUrl.pathname !== "/" || parsedUrl.search || parsedUrl.hash) {
    throw new Error("SUPABASE_URL must be an HTTPS project origin.");
  }

  return {
    url: parsedUrl.origin,
    publishableKey,
    signingSecret,
  };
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
  const origin = getForwardedRequestOrigin(event);
  const maxAge = SESSION_COOKIE_MAX_AGE;
  console.info("[supabase-auth] Session cookie issued", { secure: origin.startsWith("https://") });
  setCookie(event, SESSION_COOKIE, encodeSession(tokens, secret), {
    httpOnly: true,
    secure: origin.startsWith("https://"),
    sameSite: "lax",
    path: "/",
    maxAge,
  });
}

export function clearSupabaseSessionCookie(event: H3Event) {
  deleteCookie(event, SESSION_COOKIE, { path: "/", httpOnly: true, sameSite: "lax" });
}

export function isSameOriginAuthRequest(event: H3Event) {
  const requestOrigin = getRequestHeader(event, "origin");
  if (typeof requestOrigin !== "string") return false;
  try {
    return new URL(requestOrigin).origin === getForwardedRequestOrigin(event);
  } catch {
    return false;
  }
}

async function requestSupabase(path: string, init: RequestInit, publishableKey: string) {
  const { url } = getSupabaseConfig();
  try {
    return await fetch(`${url}/auth/v1/${path}`, {
      ...init,
      headers: {
        apikey: publishableKey,
        "Content-Type": "application/json",
        ...init.headers,
      },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new Error("Supabase Auth is temporarily unavailable.");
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
  const config = getSupabaseConfig();
  const response = await requestSupabase(
    "token?grant_type=password",
    { method: "POST", body: JSON.stringify({ email, password }) },
    config.publishableKey,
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

async function refreshSupabaseSession(tokens: SupabaseTokens, publishableKey: string) {
  const response = await requestSupabase(
    "token?grant_type=refresh_token",
    { method: "POST", body: JSON.stringify({ refresh_token: tokens.refreshToken }) },
    publishableKey,
  );
  if (!response.ok) return null;
  return tokensFromResponse(await response.json().catch(() => null));
}

async function fetchSupabaseUser(accessToken: string, publishableKey: string) {
  return requestSupabase("user", {
    method: "GET",
    headers: { Authorization: `Bearer ${accessToken}` },
  }, publishableKey);
}

export async function getSupabaseSession(event: H3Event) {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_PUBLISHABLE_KEY || !process.env.BETTER_AUTH_SECRET) return null;
  const config = getSupabaseConfig();
  const sessionCookie = getCookie(event, SESSION_COOKIE);
  if (event.url.pathname === "/portal" || event.url.pathname === "/_agent-native/auth/session") {
    console.info("[supabase-auth] Session check", { path: event.url.pathname, cookiePresent: Boolean(sessionCookie) });
  }
  if (!sessionCookie) {
    if (event.url.pathname === "/portal") console.warn("[supabase-auth] Portal request missing session cookie");
    return null;
  }
  let tokens = decodeSession(sessionCookie, config.signingSecret);
  if (!tokens) {
    console.warn("[supabase-auth] Portal session cookie could not be decoded");
    clearSupabaseSessionCookie(event);
    return null;
  }

  if (tokens.expiresAt <= Math.floor(Date.now() / 1000) + 30) {
    const refreshed = await refreshSupabaseSession(tokens, config.publishableKey);
    if (!refreshed) {
      clearSupabaseSessionCookie(event);
      return null;
    }
    tokens = refreshed;
    setSessionCookie(event, tokens, config.signingSecret);
  }

  let response = await fetchSupabaseUser(tokens.accessToken, config.publishableKey);
  if (response.status === 401) {
    const refreshed = await refreshSupabaseSession(tokens, config.publishableKey);
    if (!refreshed) {
      clearSupabaseSessionCookie(event);
      return null;
    }
    tokens = refreshed;
    setSessionCookie(event, tokens, config.signingSecret);
    response = await fetchSupabaseUser(tokens.accessToken, config.publishableKey);
  }
  if (!response.ok) {
    console.warn("[supabase-auth] Supabase rejected the portal session", { status: response.status });
    if (response.status >= 500 || response.status === 429) throw new Error("Supabase Auth is temporarily unavailable.");
    clearSupabaseSessionCookie(event);
    return null;
  }

  const user = await response.json().catch(() => null) as SupabaseUser | null;
  if (!user || typeof user.id !== "string" || typeof user.email !== "string") {
    clearSupabaseSessionCookie(event);
    return null;
  }

  const metadataName = user.user_metadata?.full_name ?? user.user_metadata?.name;
  return {
    email: user.email,
    userId: user.id,
    ...(typeof metadataName === "string" ? { name: metadataName } : {}),
    emailVerified: Boolean(user.email_confirmed_at || user.confirmed_at),
  };
}

export async function revokeSupabaseSession(event: H3Event) {
  const configured = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY && process.env.BETTER_AUTH_SECRET);
  const config = configured ? getSupabaseConfig() : null;
  const tokens = config ? decodeSession(getCookie(event, SESSION_COOKIE), config.signingSecret) : null;
  clearSupabaseSessionCookie(event);
  if (!config || !tokens) return;

  await requestSupabase("logout?scope=local", {
    method: "POST",
    headers: { Authorization: `Bearer ${tokens.accessToken}` },
  }, config.publishableKey).catch(() => null);
}
