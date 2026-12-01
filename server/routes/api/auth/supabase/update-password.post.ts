import { defineEventHandler, readBody, setResponseHeader, setResponseStatus } from "h3";

import { isSameOriginAuthRequest, updateSupabasePassword } from "../../../../supabase-auth";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "no-store");
  if (!isSameOriginAuthRequest(event)) {
    setResponseStatus(event, 403);
    return { error: "Solicitud no válida." };
  }

  const body = await readBody<{ accessToken?: unknown; password?: unknown }>(event);
  const accessToken = typeof body?.accessToken === "string" ? body.accessToken : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!accessToken || accessToken.length > 8192 || password.length < 8 || password.length > 1024) {
    setResponseStatus(event, 400);
    return { error: "El enlace no es válido o la contraseña es demasiado corta." };
  }

  try {
    const result = await updateSupabasePassword(accessToken, password);
    if (result.ok) return { ok: true };
    console.warn("[supabase-auth] Password update rejected", { status: result.status });
    const isServiceError = result.status >= 500 || result.status === 429;
    setResponseStatus(event, isServiceError ? 503 : 400);
    return {
      error: isServiceError
        ? "El servicio de acceso no está disponible temporalmente."
        : "El enlace venció o no es válido. Solicita otro correo de recuperación.",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const code = message === "Supabase Auth is not configured."
      ? "auth_config_missing"
      : message === "La configuración de Supabase Auth no es válida."
        ? "auth_config_invalid"
        : message === "Supabase Auth is temporarily unavailable."
          ? "supabase_unreachable"
          : "auth_server_error";
    console.error("[supabase-auth] Password update unavailable", { code });
    setResponseStatus(event, 503);
    return { error: "El servicio de acceso no está disponible temporalmente.", code };
  }
});
