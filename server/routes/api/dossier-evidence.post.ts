import { and, count, eq } from "drizzle-orm";
import { assertBodySize, createError, defineEventHandler, getValidatedQuery } from "h3";

import { getDb, schema } from "../../db";
import { activeAssignment, evidenceScope, matchesEvidenceFormat, maxEvidenceBytes, requireEvidenceAccess } from "../../dossier-evidence";

export default defineEventHandler(async (event) => {
  const scope = await getValidatedQuery(event, evidenceScope);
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
  const { dossierRequirements, requirements, dossierEvidence } = schema;
  return getDb().transaction(async (tx) => {
    const [assignment] = await tx.select({ formats: requirements.acceptedFormats, maxFiles: requirements.maxFiles, maxSize: requirements.maxFileSizeMb })
      .from(dossierRequirements).innerJoin(requirements, eq(requirements.id, dossierRequirements.requirementId))
      .where(activeAssignment(scope.dossierId, scope.requirementId)).for("update", { of: dossierRequirements });
    if (!assignment) throw createError({ statusCode: 404, statusMessage: "Este requisito no está solicitado en el expediente." });
    const formats = assignment.formats.toLowerCase().split(/[^a-z0-9]+/);
    const allowed = formats.includes(extension) || (extension === "jpeg" && formats.includes("jpg")) || (extension === "jpg" && formats.includes("jpeg"));
    const cap = Math.min(4, assignment.maxSize);
    if (!allowed || bytes.length > cap * 1024 * 1024) throw createError({ statusCode: 400, statusMessage: `Usa uno de estos formatos: ${assignment.formats}. Máximo ${cap} MB.` });
    const [files] = await tx.select({ count: count() }).from(dossierEvidence).where(and(eq(dossierEvidence.dossierId, scope.dossierId), eq(dossierEvidence.requirementId, scope.requirementId)));
    if (files.count >= assignment.maxFiles) throw createError({ statusCode: 409, statusMessage: "Ya se alcanzó el máximo de archivos para este requisito." });
    await tx.insert(dossierEvidence).values({ id: crypto.randomUUID(), dossierId: scope.dossierId, requirementId: scope.requirementId, fileName, fileBase64: bytes.toString("base64"), uploadedBy });
    return { ok: true };
  });
});
