import { createError, defineEventHandler } from "h3";
import { eq } from "drizzle-orm";

import { schema } from "../../../../db";
import { extractBitaScore } from "../../../../bita-report";
import { readOrganizationPdf, requireOrganizationDocumentUpload } from "../../../../portal-organizations";

export default defineEventHandler(async (event) => {
  const { db, organizationId, email } = await requireOrganizationDocumentUpload(event);

  const [existingReport] = await db.select({ id: schema.bitaReports.id }).from(schema.bitaReports).where(eq(schema.bitaReports.organizationId, organizationId)).limit(1);
  if (existingReport) throw createError({ statusCode: 409, statusMessage: "Este expediente ya tiene un reporte cargado." });

  const { pdfBuffer, fileName } = await readOrganizationPdf(event, "report");

  let extractedScore: string | null;
  try {
    extractedScore = await extractBitaScore(pdfBuffer);
  } catch {
    throw createError({ statusCode: 400, statusMessage: "No se pudo leer el PDF. Verifica que no esté dañado." });
  }

  const [reportSummary] = await db.insert(schema.bitaReports).values({
    id: crypto.randomUUID(),
    organizationId,
    fileName,
    pdfBase64: pdfBuffer.toString("base64"),
    extractedScore,
    uploadedBy: email,
  }).onConflictDoNothing({ target: schema.bitaReports.organizationId }).returning({ id: schema.bitaReports.id, fileName: schema.bitaReports.fileName, extractedScore: schema.bitaReports.extractedScore, finalScore: schema.bitaReports.finalScore, scoreStatus: schema.bitaReports.scoreStatus, uploadedAt: schema.bitaReports.uploadedAt, reviewedAt: schema.bitaReports.reviewedAt });

  if (!reportSummary) throw createError({ statusCode: 409, statusMessage: "Este expediente ya tiene un reporte cargado." });
  return { report: reportSummary };
});
