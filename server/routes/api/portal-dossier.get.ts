import { createError, defineEventHandler, getValidatedQuery, setResponseHeader } from "h3";

import { certificationDashboardQuery, getCertificationDashboard } from "../../../actions/get-certification-dashboard";
import { getSupabaseSession } from "../../supabase-auth";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  const session = await getSupabaseSession(event);
  if (!session?.emailVerified) throw createError({ statusCode: 401, statusMessage: "Inicia sesión para consultar el expediente." });
  const query = await getValidatedQuery(event, certificationDashboardQuery);
  return { email: session.email, userId: session.userId, ...await getCertificationDashboard(session, query) };
});
