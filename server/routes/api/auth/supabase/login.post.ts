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
    if (result.status === 429) {
      setResponseStatus(event, 429);
      return { error: "Intenta nuevamente en unos minutos.", code: "rate_limited" };
    }
    if (result.errorCode === "email_not_confirmed") {
      setResponseStatus(event, 403);
      return { error: "Confirma tu correo con el enlace de registro antes de iniciar sesión.", code: "email_not_confirmed" };
    }
    if (result.status >= 500 || result.status === 404 || result.errorCode === "email_provider_disabled" ||
      ((result.status === 401 || result.status === 403) && result.errorCode === "unknown")) {
      setResponseStatus(event, 503);
      return { error: "El servicio de acceso no está disponible temporalmente.", code: "supabase_service_error" };
    }
    setResponseStatus(event, 401);
    return { error: "No se pudo iniciar sesión con esas credenciales.", code: "invalid_credentials" };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const code = message === "Supabase Auth is not configured."
      ? "auth_config_missing"
      : message === "La configuración de Supabase Auth no es válida."
        ? "auth_config_invalid"
        : message === "Supabase Auth is temporarily unavailable."
          ? "supabase_unreachable"
          : "auth_server_error";
    console.error("[supabase-auth] Sign-in unavailable", { code });
    setResponseStatus(event, 503);
    return { error: "El servicio de acceso no está disponible temporalmente.", code };
  }
});
