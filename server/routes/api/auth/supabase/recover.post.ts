import { defineEventHandler, readBody, setResponseHeader, setResponseStatus } from "h3";

import { isSameOriginAuthRequest, requestSupabasePasswordRecovery } from "../../../../supabase-auth";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "no-store");
  if (!isSameOriginAuthRequest(event)) {
    setResponseStatus(event, 403);
    return { error: "Solicitud no válida." };
  }

  const body = await readBody<{ email?: unknown }>(event);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email || email.length > 320 || !email.includes("@")) {
    setResponseStatus(event, 400);
    return { error: "Ingresa un correo electrónico válido." };
  }

  try {
    const result = await requestSupabasePasswordRecovery(event, email);
    if (result.ok) return { ok: true };
    console.warn("[supabase-auth] Recovery email request rejected", { status: result.status });
    setResponseStatus(event, result.status === 429 ? 429 : 503);
    return { error: "No se pudo enviar el correo de recuperación." };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const code = message === "Supabase Auth is not configured."
      ? "auth_config_missing"
      : message === "La configuración de Supabase Auth no es válida."
        ? "auth_config_invalid"
        : message === "Supabase Auth is temporarily unavailable."
          ? "supabase_unreachable"
          : "auth_server_error";
    console.error("[supabase-auth] Recovery email unavailable", { code });
    setResponseStatus(event, 503);
    return { error: "El servicio de acceso no está disponible temporalmente.", code };
  }
});
