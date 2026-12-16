import { and, count, eq, lt, sql } from "drizzle-orm";
import { assertBodySize, createError, defineEventHandler, getValidatedQuery } from "h3";
import { z } from "zod";

import { evidenceBytesPerMb, evidenceLimitMb, evidencePartBytes, evidenceRequestBytes, maxEvidenceParts } from "../../../app/lib/dossier-evidence";
import { getDb, schema } from "../../db";
import { activeAssignment, evidenceRound, evidenceScope, matchesEvidenceFormat, requireEvidenceAccess } from "../../dossier-evidence";

const uploadScope = evidenceScope.extend({ round: z.coerce.number().int().min(0).max(2147483647).default(0) });
const inputs = z.union([
  uploadScope.extend({ uploadId: z.uuid(), part: z.coerce.number().int().min(0).max(maxEvidenceParts - 1), totalBytes: z.coerce.number().int().gt(evidenceRequestBytes).max(2147483647) }),
  uploadScope.extend({ uploadId: z.never().optional(), part: z.never().optional(), totalBytes: z.never().optional() }),
]);

export default defineEventHandler(async (event) => {
  const scope = await getValidatedQuery(event, inputs);
  const uploader = await requireEvidenceAccess(event, scope, "upload");
  const encodedName = event.req.headers.get("x-evidence-name") ?? "";
  if (!encodedName || encodedName.length > 2160) throw createError({ statusCode: 400, statusMessage: "Falta el nombre del archivo." });
  let fileName: string;
  try {
    fileName = decodeURIComponent(encodedName).replace(/[^\p{L}\p{N}._ -]+/gu, "_");
  } catch {
    throw createError({ statusCode: 400, statusMessage: "El nombre del archivo no es válido." });
  }
  const extension = fileName.includes(".") ? fileName.slice(fileName.lastIndexOf(".") + 1).toLowerCase() : "";
  if (!extension || fileName.length > 180) throw createError({ statusCode: 400, statusMessage: "El nombre o formato del archivo no es válido." });
  assertBodySize(event, scope.uploadId ? evidencePartBytes : evidenceRequestBytes);
  const bytes = Buffer.from(await event.req.arrayBuffer());
  if (!scope.uploadId && !matchesEvidenceFormat(extension, bytes)) {
    throw createError({ statusCode: 400, statusMessage: "El nombre o formato del archivo no es válido." });
  }
  const { dossierRequirements, requirements, dossierEvidence, dossierEvidenceReviews, dossierEvidenceUploads: uploads } = schema;
  const { dossierId, requirementId } = scope;
  return getDb().transaction(async (tx) => {
    const [assignment] = await tx.select({ formats: requirements.acceptedFormats, maxFiles: requirements.maxFiles, maxSize: requirements.maxFileSizeMb })
      .from(dossierRequirements).innerJoin(requirements, eq(requirements.id, dossierRequirements.requirementId))
      .where(activeAssignment(dossierId, requirementId)).for("update", { of: dossierRequirements });
    if (!assignment) throw createError({ statusCode: 404, statusMessage: "Este requisito no está solicitado en el expediente." });
    const cap = evidenceLimitMb(requirementId, assignment.maxSize);
    if ((scope.totalBytes ?? bytes.length) > cap * evidenceBytesPerMb) throw createError({ statusCode: 413, statusMessage: `El archivo supera el límite de ${cap} MB para este requisito.` });
    const formats = assignment.formats.toLowerCase().split(/[^a-z0-9]+/);
    const allowed = formats.includes(extension) || (extension === "jpeg" && formats.includes("jpg")) || (extension === "jpg" && formats.includes("jpeg"));
    if (!allowed) throw createError({ statusCode: 400, statusMessage: `Usa uno de estos formatos: ${assignment.formats}.` });
    const reviewKey = and(eq(dossierEvidenceReviews.dossierId, dossierId), eq(dossierEvidenceReviews.requirementId, requirementId));
    const [review] = await tx.select().from(dossierEvidenceReviews).where(reviewKey);
    if (review?.status === "en_revision" || review?.status === "aprobado") {
      throw createError({ statusCode: 409, statusMessage: "Este requisito no admite cargas en su estado actual." });
    }
    const round = (review?.round ?? 0) + (review?.status === "correcciones" ? 1 : 0);
    if (scope.round !== round) throw createError({ statusCode: 409, statusMessage: "La revisión cambió. Actualiza el requisito antes de enviar el archivo." });
    const [files] = await tx.select({ count: count() }).from(dossierEvidence).where(evidenceRound(dossierId, requirementId, round));
    if (files.count >= assignment.maxFiles) throw createError({ statusCode: 409, statusMessage: "Ya se alcanzó el máximo de archivos para este envío." });

    const fileBase64 = bytes.toString("base64");
    const id = crypto.randomUUID();
    if (scope.uploadId) {
      const { uploadId, part, totalBytes } = scope;
      const remaining = totalBytes - part * evidencePartBytes;
      if (remaining <= 0 || bytes.length !== Math.min(evidencePartBytes, remaining)) {
        throw createError({ statusCode: 400, statusMessage: "La parte recibida no coincide con el tamaño del archivo." });
      }
      const accountId = uploader.authUserId;
      const key = and(eq(uploads.dossierId, dossierId), eq(uploads.requirementId, requirementId), eq(uploads.accountId, accountId));
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 60 * 60 * 1000).toISOString();
      const isOffice = extension === "docx" || extension === "xlsx";
      if (part === 0) {
        if (!isOffice && !matchesEvidenceFormat(extension, bytes)) {
          throw createError({ statusCode: 400, statusMessage: "El nombre o formato del archivo no es válido." });
        }
        await tx.delete(uploads).where(lt(uploads.expiresAt, now.toISOString()));
        const state = { uploadId, round, fileName, fileSize: totalBytes, nextPart: 1, fileBase64, expiresAt };
        await tx.insert(uploads).values({ dossierId, requirementId, accountId, ...state }).onConflictDoUpdate({
          target: [uploads.dossierId, uploads.requirementId, uploads.accountId], set: state,
        });
        return { ok: true };
      }
      const [staged] = await tx.select({ uploadId: uploads.uploadId, round: uploads.round, fileName: uploads.fileName, fileSize: uploads.fileSize, nextPart: uploads.nextPart, expiresAt: uploads.expiresAt })
        .from(uploads).where(key);
      if (!staged || staged.uploadId !== uploadId || staged.round !== round || staged.fileName !== fileName || staged.fileSize !== totalBytes || staged.nextPart !== part || staged.expiresAt <= now.toISOString()) {
        throw createError({ statusCode: 409, statusMessage: "La carga quedó incompleta o venció. Vuelve a enviar el archivo." });
      }
      // Each full part is a multiple of three bytes, so only the last part may have Base64 padding.
      const combined = sql<string>`${uploads.fileBase64} || ${fileBase64}`;
      if (remaining > evidencePartBytes) {
        await tx.update(uploads).set({ fileBase64: combined, nextPart: part + 1, expiresAt }).where(key);
        return { ok: true };
      }
      if (isOffice) {
        const [complete] = await tx.select({ fileBase64: combined }).from(uploads).where(key);
        if (!matchesEvidenceFormat(extension, Buffer.from(complete.fileBase64, "base64"))) {
          throw createError({ statusCode: 400, statusMessage: "El nombre o formato del archivo no es válido." });
        }
      }
      await tx.execute(sql`insert into ${dossierEvidence} (id, dossier_id, requirement_id, round, file_name, file_base64, uploaded_by)
        select ${id}, dossier_id, requirement_id, round, file_name, ${combined}, ${uploader.email} from ${uploads} where ${key}`);
      await tx.delete(uploads).where(key);
    } else {
      await tx.insert(dossierEvidence).values({ id, dossierId, requirementId, round, fileName, fileBase64, uploadedBy: uploader.email });
    }
    if (review?.status === "correcciones") {
      await tx.update(dossierEvidenceReviews).set({ round, status: "cargado", note: null }).where(reviewKey);
    }
    return { ok: true };
  });
});
