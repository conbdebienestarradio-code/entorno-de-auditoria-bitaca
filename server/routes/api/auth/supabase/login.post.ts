import { defineEventHandler, getMethod, readBody, setResponseHeader, setResponseStatus } from "h3";

import { isSameOriginAuthRequest, signInWithSupabase } from "../../../../supabase-auth";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "no-store");
  if (getMethod(event) !== "POST") {
    setResponseStatus(event, 405);
    return { error: "Método no permitido." };
  }
  if (!isSameOriginAuthRequest(event)) {
    setResponseStatus(event, 403);
    return { error: "Solicitud no válida." };
  }

  const body = await readBody<{ email?: unknown; password?: unknown }>(event);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || email.length > 320 || !email.includes("@") || !password || password.length > 1024) {
    setResponseStatus(event, 400);
    return { error: "Ingresa un correo y una contraseña válidos." };
  }

  try {
    const result = await signInWithSupabase(event, email, password);
    if (result.ok) {
      console.info("[supabase-auth] Portal sign-in accepted");
      return { ok: true };
    }
    console.warn("[supabase-auth] Sign-in rejected", { status: result.status, errorCode: result.errorCode });
    setResponseStatus(event, result.status === 429 ? 429 : result.status >= 500 ? 503 : 401);
    return { error: result.status === 429 ? "Intenta nuevamente en unos minutos." : "No se pudo iniciar sesión con esas credenciales." };
  } catch {
    setResponseStatus(event, 503);
    return { error: "El servicio de acceso no está disponible temporalmente." };
  }
});
