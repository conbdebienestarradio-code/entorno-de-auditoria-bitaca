import { createError, defineEventHandler, getRouterParam, setResponseHeader } from "h3";
import { eq } from "drizzle-orm";

import { getDb, schema } from "../../../../db";
import { getSupabaseSession } from "../../../../supabase-auth";
import { getPortalRoles } from "../../../../portal-roles";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  setResponseHeader(event, "X-Content-Type-Options", "nosniff");
  setResponseHeader(event, "Cross-Origin-Resource-Policy", "same-origin");

  const session = await getSupabaseSession(event);
  const email = session?.email;
  if (!session?.emailVerified || !email) throw createError({ statusCode: 401, statusMessage: "Inicia sesión para ver el reporte." });
  const organizationId = getRouterParam(event, "organizationId");
  if (!organizationId) throw createError({ statusCode: 400, statusMessage: "Falta la organización." });

  const db = getDb();
  const [organization] = await db.select({ id: schema.organizations.id, ownerEmail: schema.organizations.ownerEmail }).from(schema.organizations).where(eq(schema.organizations.id, organizationId)).limit(1);
  if (!organization) throw createError({ statusCode: 404, statusMessage: "No se encontró la organización." });

  const roles = await getPortalRoles({ authUserId: session.authUserId, email });
  const hasAccess = organization.ownerEmail.toLowerCase() === email.toLowerCase() || roles.includes("admin") || roles.includes("auditor");
  if (!hasAccess) throw createError({ statusCode: 403, statusMessage: "No tienes acceso a este reporte." });

  const [report] = await db.select({ fileName: schema.bitaReports.fileName, pdfBase64: schema.bitaReports.pdfBase64 }).from(schema.bitaReports).where(eq(schema.bitaReports.organizationId, organizationId)).limit(1);
  if (!report) throw createError({ statusCode: 404, statusMessage: "No hay un reporte cargado." });

  const safeFileName = report.fileName.replace(/[^A-Za-z0-9._-]/g, "_");
  setResponseHeader(event, "Content-Type", "application/pdf");
  setResponseHeader(event, "Content-Disposition", `inline; filename="${safeFileName}"`);
  return Buffer.from(report.pdfBase64, "base64");
});
