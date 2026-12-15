import { and, count, eq } from "drizzle-orm";
import { assertBodySize, createError, defineEventHandler, getValidatedQuery } from "h3";
import { z } from "zod";

import { getDb, schema } from "../../db";
import { activeAssignment, evidenceRound, evidenceScope, matchesEvidenceFormat, maxEvidenceBytes, requireEvidenceAccess } from "../../dossier-evidence";

const inputs = evidenceScope.extend({ round: z.coerce.number().int().min(0).max(2147483647).default(0) });

export default defineEventHandler(async (event) => {
  const scope = await getValidatedQuery(event, inputs);
  const uploadedBy = await requireEvidenceAccess(event, scope, true);
  const encodedName = event.req.headers.get("x-evidence-name") ?? "";
  if (!encodedName || encodedName.length > 2160) throw createError({ statusCode: 400, statusMessage: "Falta el nombre del archivo." });
  let fileName: string;
  try {
    fileName = decodeURIComponent(encodedName).replace(/[^\p{L}\p{N}._ -]+/gu, "_");
  } catch {
    throw createError({ statusCode: 400, statusMessage: "El nombre del archivo no es válido." });
  }
  const extension = fileName.includes(".") ? fileName.slice(fileName.lastIndexOf(".") + 1).toLowerCase() : "";
  assertBodySize(event, maxEvidenceBytes);
  const bytes = Buffer.from(await event.req.arrayBuffer());
  if (fileName.length > 180 || !matchesEvidenceFormat(extension, bytes)) {
    throw createError({ statusCode: 400, statusMessage: "El nombre o formato del archivo no es válido." });
  }
  const { dossierRequirements, requirements, dossierEvidence, dossierEvidenceReviews } = schema;
  const { dossierId, requirementId } = scope;
  return getDb().transaction(async (tx) => {
    const [assignment] = await tx.select({ formats: requirements.acceptedFormats, maxFiles: requirements.maxFiles, maxSize: requirements.maxFileSizeMb })
      .from(dossierRequirements).innerJoin(requirements, eq(requirements.id, dossierRequirements.requirementId))
      .where(activeAssignment(scope.dossierId, scope.requirementId)).for("update", { of: dossierRequirements });
    if (!assignment) throw createError({ statusCode: 404, statusMessage: "Este requisito no está solicitado en el expediente." });
    const formats = assignment.formats.toLowerCase().split(/[^a-z0-9]+/);
    const allowed = formats.includes(extension) || (extension === "jpeg" && formats.includes("jpg")) || (extension === "jpg" && formats.includes("jpeg"));
    if (bytes.length > assignment.maxSize * 1024 * 1024) throw createError({ statusCode: 413, statusMessage: `El archivo supera el límite de ${assignment.maxSize} MB para este requisito.` });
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
    await tx.insert(dossierEvidence).values({ id: crypto.randomUUID(), dossierId, requirementId, round, fileName, fileBase64: bytes.toString("base64"), uploadedBy });
    if (review?.status === "correcciones") {
      await tx.update(dossierEvidenceReviews).set({ round, status: "cargado", note: null }).where(reviewKey);
    }
    return { ok: true };
  });
});
