import { defineEventHandler, getMethod, setResponseHeader, setResponseStatus } from "h3";

import { isSameOriginAuthRequest, revokeSupabaseSession } from "../../../../supabase-auth";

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

  await revokeSupabaseSession(event);
  return { ok: true };
});
