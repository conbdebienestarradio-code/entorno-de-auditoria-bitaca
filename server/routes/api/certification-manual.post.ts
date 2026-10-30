import { eq } from "drizzle-orm";
import { createError, defineEventHandler, getRequestHeader, readFormData, setResponseHeader } from "h3";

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

  const fileName = file.name.replace(/[^\p{L}\p{N}._-]+/gu, "_").slice(0, 120) || "manual-sello.pdf";
  const uploadedAt = new Date().toISOString();
  const db = getDb();
  await db.insert(schema.certificationManuals).values({
    id: "current",
    draftFileName: fileName,
    draftPdfBase64: pdfBuffer.toString("base64"),
    draftUploadedBy: email,
    draftUploadedAt: uploadedAt,
  }).onConflictDoUpdate({
    target: schema.certificationManuals.id,
    set: { draftFileName: fileName, draftPdfBase64: pdfBuffer.toString("base64"), draftUploadedBy: email, draftUploadedAt: uploadedAt },
  });
  const [manual] = await db.select({ draftFileName: schema.certificationManuals.draftFileName, draftUploadedAt: schema.certificationManuals.draftUploadedAt }).from(schema.certificationManuals).where(eq(schema.certificationManuals.id, "current")).limit(1);
  return { draft: manual };
});
