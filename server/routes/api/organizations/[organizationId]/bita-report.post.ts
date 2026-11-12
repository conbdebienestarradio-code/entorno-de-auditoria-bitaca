import { createError, defineEventHandler, getRequestHeader, getRouterParam, readFormData, setResponseHeader } from "h3";
import { eq } from "drizzle-orm";

import { getDb, schema } from "../../../../db";
import { extractBitaScore } from "../../../../bita-report";
import { getSupabaseSession, isSameOriginAuthRequest } from "../../../../supabase-auth";
import { getPortalRoles } from "../../../../portal-roles";

const MAX_PDF_SIZE = 8 * 1024 * 1024;
const MAX_REQUEST_SIZE = MAX_PDF_SIZE + 512 * 1024;

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  if (!isSameOriginAuthRequest(event)) throw createError({ statusCode: 403, statusMessage: "Solicitud no válida." });

  const session = await getSupabaseSession(event);
  const email = session?.email;
  if (!session?.emailVerified || !email) throw createError({ statusCode: 401, statusMessage: "Inicia sesión para cargar el reporte." });

  const organizationId = getRouterParam(event, "organizationId");
  if (!organizationId) throw createError({ statusCode: 400, statusMessage: "Falta la organización." });

  const db = getDb();
  const [organization] = await db.select({ id: schema.organizations.id, ownerEmail: schema.organizations.ownerEmail }).from(schema.organizations).where(eq(schema.organizations.id, organizationId)).limit(1);
  if (!organization) throw createError({ statusCode: 404, statusMessage: "No se encontró la organización." });
  const roles = await getPortalRoles({ authUserId: session.authUserId, email });
  if (organization.ownerEmail.toLowerCase() !== email.toLowerCase() && !roles.includes("admin")) {
    throw createError({ statusCode: 403, statusMessage: "No tienes acceso a este expediente." });
  }

  const [existingReport] = await db.select({ id: schema.bitaReports.id }).from(schema.bitaReports).where(eq(schema.bitaReports.organizationId, organizationId)).limit(1);
  if (existingReport) throw createError({ statusCode: 409, statusMessage: "Este expediente ya tiene un reporte cargado." });

  const contentLength = Number(getRequestHeader(event, "content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_SIZE) {
    throw createError({ statusCode: 413, statusMessage: "El reporte PDF no puede superar 8 MB." });
  }

  const formData = await readFormData(event);
  const report = formData.get("report");
  if (!(report instanceof File) || report.size === 0 || report.size > MAX_PDF_SIZE) {
    throw createError({ statusCode: 400, statusMessage: "Adjunta un PDF de hasta 8 MB." });
  }

  const pdfBuffer = Buffer.from(await report.arrayBuffer());
  if (pdfBuffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
    throw createError({ statusCode: 400, statusMessage: "El archivo seleccionado no es un PDF válido." });
  }

  let extractedScore: string | null;
  try {
    extractedScore = await extractBitaScore(pdfBuffer);
  } catch {
    throw createError({ statusCode: 400, statusMessage: "No se pudo leer el PDF. Verifica que no esté dañado." });
  }

  const fileName = report.name.replace(/[^\p{L}\p{N}._-]+/gu, "_").slice(0, 120) || "reporte-bitaca.pdf";
  const [reportSummary] = await db.insert(schema.bitaReports).values({
    id: crypto.randomUUID(),
    organizationId,
    fileName,
    pdfBase64: pdfBuffer.toString("base64"),
    extractedScore,
    uploadedBy: email,
  }).returning({ id: schema.bitaReports.id, fileName: schema.bitaReports.fileName, extractedScore: schema.bitaReports.extractedScore, finalScore: schema.bitaReports.finalScore, scoreStatus: schema.bitaReports.scoreStatus, uploadedAt: schema.bitaReports.uploadedAt, reviewedAt: schema.bitaReports.reviewedAt });

  return { report: reportSummary };
});
