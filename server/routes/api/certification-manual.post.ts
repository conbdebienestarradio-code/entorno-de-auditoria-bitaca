import { eq } from "drizzle-orm";
import { createError, defineEventHandler, getRequestHeader, readFormData, setResponseHeader } from "h3";

import { extractCertificationManual, ManualPdfExtractionError } from "../../certification-manual-pdf";
import { getDb, schema } from "../../db";
import { getSupabaseSession, isSameOriginAuthRequest } from "../../supabase-auth";
import { getPortalRoles } from "../../portal-roles";

const MAX_PDF_SIZE = 8 * 1024 * 1024;

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  if (!isSameOriginAuthRequest(event)) throw createError({ statusCode: 403, statusMessage: "Solicitud no válida." });

  const session = await getSupabaseSession(event);
  const email = session?.email;
  if (!session?.emailVerified || !email) throw createError({ statusCode: 401, statusMessage: "Inicia sesión para cargar el manual." });
  const roles = await getPortalRoles({ authUserId: session.authUserId, email });
  if (!roles.includes("admin")) throw createError({ statusCode: 403, statusMessage: "Solo Administración puede gestionar el manual." });

  const contentLength = Number(getRequestHeader(event, "content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_PDF_SIZE + 512 * 1024) {
    throw createError({ statusCode: 413, statusMessage: "El manual PDF no puede superar 8 MB." });
  }

  const formData = await readFormData(event);
  const file = formData.get("manual");
  if (!(file instanceof File) || file.size === 0 || file.size > MAX_PDF_SIZE) {
    throw createError({ statusCode: 400, statusMessage: "Adjunta un PDF de hasta 8 MB." });
  }
  const pdfBuffer = Buffer.from(await file.arrayBuffer());
  if (pdfBuffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
    throw createError({ statusCode: 400, statusMessage: "El archivo seleccionado no es un PDF válido." });
  }

  let extraction: Awaited<ReturnType<typeof extractCertificationManual>>;
  try {
    extraction = await extractCertificationManual(pdfBuffer);
  } catch (error) {
    if (error instanceof ManualPdfExtractionError) {
      throw createError({ statusCode: 400, statusMessage: error.message });
    }
    throw createError({ statusCode: 400, statusMessage: "No fue posible leer el PDF. Verifica que el archivo no esté dañado." });
  }

  const fileName = file.name.replace(/[^\p{L}\p{N}._-]+/gu, "_").slice(0, 120) || "manual-sello.pdf";
  const uploadedAt = new Date().toISOString();
  const db = getDb();
  const draftSections = extraction.sections.length ? extraction.sections : undefined;
  await db.insert(schema.certificationManuals).values({
    id: "current",
    draftFileName: fileName,
    draftPdfBase64: pdfBuffer.toString("base64"),
    draftUploadedBy: email,
    draftUploadedAt: uploadedAt,
    ...(draftSections ? { draftSections, draftContentUpdatedBy: email, draftContentUpdatedAt: uploadedAt } : {}),
  }).onConflictDoUpdate({
    target: schema.certificationManuals.id,
    set: {
      draftFileName: fileName,
      draftPdfBase64: pdfBuffer.toString("base64"),
      draftUploadedBy: email,
      draftUploadedAt: uploadedAt,
      ...(draftSections ? { draftSections, draftContentUpdatedBy: email, draftContentUpdatedAt: uploadedAt } : {}),
    },
  });
  const [manual] = await db.select({ draftFileName: schema.certificationManuals.draftFileName, draftUploadedAt: schema.certificationManuals.draftUploadedAt, draftTitle: schema.certificationManuals.draftTitle, draftCode: schema.certificationManuals.draftCode, draftVersion: schema.certificationManuals.draftVersion, draftStatus: schema.certificationManuals.draftStatus, draftSections: schema.certificationManuals.draftSections, draftContentUpdatedBy: schema.certificationManuals.draftContentUpdatedBy, draftContentUpdatedAt: schema.certificationManuals.draftContentUpdatedAt }).from(schema.certificationManuals).where(eq(schema.certificationManuals.id, "current")).limit(1);
  const warning = extraction.pagesWithoutText.length ? `No se detectó texto seleccionable en las páginas ${extraction.pagesWithoutText.join(", ")}. Esas páginas pueden contener imágenes o escaneos; el portal no aplica OCR.` : extraction.sections.length ? null : "No se encontró texto seleccionable en el PDF. El archivo se guardó, pero el contenido deberá transcribirse manualmente.";
  return { draft: manual, extraction: { pageCount: extraction.pageCount, pagesWithText: extraction.pagesWithText, sectionCount: extraction.sections.length, warning } };
});
