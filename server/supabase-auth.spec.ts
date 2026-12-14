import { H3, type H3Event } from "h3";
import { afterEach, describe, expect, it, vi } from "vitest";

import portalAuth from "./middleware/auth";
import { getSupabaseSession, signInWithSupabase } from "./supabase-auth";

vi.mock("@agent-native/core/server", () => ({
  runAuthGuard: async (event: H3Event) => ({ session: await getSupabaseSession(event) }),
  readDeployCredentialEnv: (name: string) => ({
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test-fixture",
    BETTER_AUTH_SECRET: "fixture-cookie-secret",
  })[name],
}));

const email = "test@example.test";
const user = { id: "test-user", email, email_confirmed_at: "2026-01-01T00:00:00Z" };
const api = new H3()
  .post("/login", (event) => signInWithSupabase(event, email, "fixture"))
  .get("/portal", portalAuth)
  .get("/session", async (event) => {
    const [session] = await Promise.all([getSupabaseSession(event), getSupabaseSession(event)]);
    return { session };
  });

function getSession(cookie: string) {
  return api.fetch(new Request("https://portal.example.test/session", { headers: { cookie } }));
}

async function signIn(expiresIn = 0) {
  upstream.mockResolvedValueOnce(Response.json({ access_token: "old-access", refresh_token: "old-refresh", expires_in: expiresIn }));
  const response = await api.fetch(new Request("https://portal.example.test/login", { method: "POST" }));
  expect(response.status).toBe(200);
  return response.headers.get("set-cookie")!.split(";")[0];
}

const refreshedTokens = () => Response.json({ access_token: "new-access", refresh_token: "new-refresh", expires_in: 3600 });
const upstream = vi.fn<typeof fetch>();

afterEach(() => {
  upstream.mockReset();
  vi.unstubAllGlobals();
});

describe("Supabase portal sessions", () => {
  it("sends older dossier links to the public page when opened outside the portal even with a live session cookie", async () => {
    vi.stubGlobal("fetch", upstream);
    const cookie = await signIn(3600);
    upstream.mockClear();
    const link = "https://portal.example.test/portal?empresa=0eb7ad1d-faf3-4d23-bb33-2f6d564e5f90&vista=expediente";
    for (const site of ["cross-site", "same-site", "none", undefined]) {
      for (const url of [link, link.replace("&", "&amp;")]) {
        const response = await api.fetch(new Request(url, { headers: { cookie, ...(site ? { "sec-fetch-site": site } : {}) } }));
        expect(response.status).toBe(302);
        expect(response.headers.get("location")).toBe("/informacion");
        expect(response.headers.get("cache-control")).toBe("private, no-store");
        expect(response.headers.get("content-type")).toBeNull();
      }
    }
    expect(upstream).not.toHaveBeenCalled();

    upstream.mockResolvedValueOnce(Response.json(user));
    const authorized = await api.fetch(new Request(link, { headers: { cookie, "sec-fetch-site": "same-origin" } }));
    expect(await authorized.json()).toMatchObject({ session: { email, authUserId: user.id } });
    const anonymous = await api.fetch(new Request(link, { headers: { "sec-fetch-site": "same-origin" } }));
    expect(await anonymous.json()).toEqual({ session: null });
    expect(upstream).toHaveBeenCalledTimes(1);
  });
  it.each([429, 503])("keeps the session cookie when renewal returns a temporary %i", async (status) => {
    vi.stubGlobal("fetch", upstream);
    const cookie = await signIn();
    upstream.mockResolvedValueOnce(Response.json({}, { status }));
    const unavailable = await getSession(cookie);
    expect(unavailable.status).toBe(503);
    expect(unavailable.headers.has("set-cookie")).toBe(false);

    upstream.mockResolvedValueOnce(refreshedTokens()).mockResolvedValueOnce(Response.json(user));
    const recovered = await getSession(cookie);
    expect(await recovered.json()).toMatchObject({ session: { email, authUserId: user.id, emailVerified: true } });
    expect(recovered.headers.get("set-cookie")).toContain("cbdb_supabase_session=");
  });

  it("does not report an unreadable successful user response as signed out", async () => {
    vi.stubGlobal("fetch", upstream);
    const cookie = await signIn(3600);
    upstream.mockResolvedValueOnce(new Response("invalid json"));
    const response = await getSession(cookie);
    expect(response.status).toBe(503);
    expect(response.headers.has("set-cookie")).toBe(false);
  });

  it("rejects a revoked refresh token without clearing a newer cookie", async () => {
    vi.stubGlobal("fetch", upstream);
    const cookie = await signIn();
    upstream.mockResolvedValueOnce(Response.json({ code: "refresh_token_not_found" }, { status: 400 }));
    const response = await getSession(cookie);
    expect(await response.json()).toEqual({ session: null });
    expect(response.headers.has("set-cookie")).toBe(false);
  });

  it("shares token renewal across requests and only validates each request once", async () => {
    vi.stubGlobal("fetch", upstream);
    const cookie = await signIn();
    let release!: (response: Response) => void;
    upstream.mockClear().mockImplementation((input) => String(input).includes("grant_type=refresh_token")
      ? new Promise((resolve) => { release = resolve; })
      : Promise.resolve(Response.json(user)));
    const requests = Promise.all([getSession(cookie), getSession(cookie), getSession(cookie)]);
    await vi.waitFor(() => expect(upstream).toHaveBeenCalledTimes(1));
    release(refreshedTokens());
    const responses = await requests;
    for (const response of responses) {
      expect(await response.json()).toMatchObject({ session: { email, authUserId: user.id } });
      expect(response.headers.getSetCookie()).toHaveLength(1);
    }
    const paths = upstream.mock.calls.map(([input]) => String(input).split("/auth/v1/")[1]);
    expect(paths).toEqual(["token?grant_type=refresh_token", "user", "user", "user"]);
  });
});
