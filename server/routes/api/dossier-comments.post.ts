import { eq } from "drizzle-orm";
import { assertBodySize, createError, defineEventHandler, getValidatedQuery } from "h3";

import { dossierCommentMaxLength, dossierComplementLimitMb, evidenceBytesPerMb } from "../../../app/lib/dossier-evidence";
import { getDb, schema } from "../../db";
import { activeAssignment, evidenceScope, matchesEvidenceFormat, requireEvidenceAccess } from "../../dossier-evidence";

const fileLimit = dossierComplementLimitMb * evidenceBytesPerMb;

export default defineEventHandler(async (event) => {
  const scope = await getValidatedQuery(event, evidenceScope);
  const author = await requireEvidenceAccess(event, scope, "comment");
  const contentType = event.req.headers.get("content-type");
  if (!contentType?.toLowerCase().startsWith("multipart/form-data;")) {
    throw createError({ statusCode: 400, statusMessage: "El mensaje no tiene un formato válido." });
  }
  assertBodySize(event, fileLimit + 64 * 1024);
  let form: FormData;
  try {
    // H3's body limiter drops the multipart boundary when calling request.formData().
    form = await new Response(event.req.body, { headers: { "Content-Type": contentType } }).formData();
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    throw createError({ statusCode: 400, statusMessage: "No se pudo leer el mensaje o su adjunto." });
  }
  const text = form.get("message");
  const message = typeof text === "string" ? text.trim() : "";
  const file = form.get("attachment");
  if (message.length > dossierCommentMaxLength || (!message && !file) || typeof file === "string" || form.getAll("attachment").length > 1) {
    throw createError({ statusCode: 400, statusMessage: "Escribe un comentario válido o adjunta un archivo complementario." });
  }
  let fileName: string | null = null;
  let fileBase64: string | null = null;
  if (file) {
    if (file.size > fileLimit) throw createError({ statusCode: 413, statusMessage: `El adjunto supera el límite de ${dossierComplementLimitMb} MB.` });
    fileName = file.name.replace(/[^\p{L}\p{N}._ -]+/gu, "_").trim();
    const extension = fileName.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase() ?? "";
    const bytes = Buffer.from(await file.arrayBuffer());
    if (!fileName || fileName.length > 180 || !matchesEvidenceFormat(extension, bytes)) {
      throw createError({ statusCode: 400, statusMessage: "El nombre o formato del adjunto no es válido. Usa PDF, DOCX, XLSX, JPG o PNG." });
    }
    fileBase64 = bytes.toString("base64");
  }
  const { dossierComments, dossierRequirements, requirements } = schema;
  const { dossierId, requirementId } = scope;
  return getDb().transaction(async (tx) => {
    const [assignment] = await tx.select({ id: dossierRequirements.requirementId }).from(dossierRequirements)
      .innerJoin(requirements, eq(requirements.id, dossierRequirements.requirementId))
      .where(activeAssignment(dossierId, requirementId)).for("share");
    if (!assignment) throw createError({ statusCode: 404, statusMessage: "Este requisito no está solicitado en el expediente." });
    await tx.insert(dossierComments).values({
      id: crypto.randomUUID(), dossierId, requirementId, authorId: author.authUserId, authorRole: author.authorRole,
      message, fileName, fileBase64, createdAt: new Date().toISOString(),
    });
    return { ok: true };
  });
});
