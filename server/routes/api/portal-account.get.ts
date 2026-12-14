import { createError, defineEventHandler, setResponseHeader } from "h3";

import { getPortalAccountAccess } from "../../portal-organizations";
import { getSupabaseSession } from "../../supabase-auth";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  const session = await getSupabaseSession(event);
  if (!session?.emailVerified) throw createError({ statusCode: 401, statusMessage: "Inicia sesión para consultar tus permisos." });
  return { ...await getPortalAccountAccess(session), userId: session.userId };
});
