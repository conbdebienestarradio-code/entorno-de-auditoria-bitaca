import { eq } from "drizzle-orm";
import { createError, defineEventHandler, setResponseHeader } from "h3";

import { getDb, schema } from "../../db";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "public, max-age=0, must-revalidate");
  setResponseHeader(event, "X-Content-Type-Options", "nosniff");
  const [manual] = await getDb().select({ fileName: schema.certificationManuals.publishedFileName, pdfBase64: schema.certificationManuals.publishedPdfBase64 }).from(schema.certificationManuals).where(eq(schema.certificationManuals.id, "current")).limit(1);
  if (!manual?.fileName || !manual.pdfBase64) throw createError({ statusCode: 404, statusMessage: "No hay un manual publicado." });
  const safeFileName = manual.fileName.replace(/[^A-Za-z0-9._-]/g, "_");
  setResponseHeader(event, "Content-Type", "application/pdf");
  setResponseHeader(event, "Content-Disposition", `inline; filename="${safeFileName}"`);
  return Buffer.from(manual.pdfBase64, "base64");
});
