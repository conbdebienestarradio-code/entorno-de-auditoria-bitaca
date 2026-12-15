import { and, eq, sql } from "drizzle-orm";
import { createError, defineEventHandler, getValidatedQuery, setResponseHeader } from "h3";
import { z } from "zod";

import { evidencePartBytes, evidenceRequestBytes, maxEvidenceParts } from "../../../app/lib/dossier-evidence";
import { getDb, schema } from "../../db";
import { activeAssignment, evidenceScope, requireEvidenceAccess } from "../../dossier-evidence";

const inputs = evidenceScope.extend({ id: z.uuid(), part: z.coerce.number().int().min(0).max(maxEvidenceParts - 1).optional() });
const partCharacters = evidencePartBytes / 3 * 4;
const fullResponseCharacters = Math.ceil(evidenceRequestBytes / 3) * 4;

export default defineEventHandler(async (event) => {
  const scope = await getValidatedQuery(event, inputs);
  await requireEvidenceAccess(event, scope);
  const { dossierEvidence, dossierRequirements, requirements } = schema;
  const encodedLength = sql<number>`octet_length(${dossierEvidence.fileBase64})`;
  const content = scope.part === undefined
    ? sql<string | null>`case when ${encodedLength} <= ${fullResponseCharacters} then ${dossierEvidence.fileBase64} end`
    : sql<string>`substring(${dossierEvidence.fileBase64}, ${scope.part * partCharacters + 1}::integer, ${partCharacters}::integer)`;
  const [file] = await getDb().select({ name: dossierEvidence.fileName, length: encodedLength, content }).from(dossierEvidence)
    .innerJoin(dossierRequirements, and(eq(dossierRequirements.dossierId, dossierEvidence.dossierId), eq(dossierRequirements.requirementId, dossierEvidence.requirementId)))
    .innerJoin(requirements, eq(requirements.id, dossierRequirements.requirementId))
    .where(and(eq(dossierEvidence.id, scope.id), activeAssignment(scope.dossierId, scope.requirementId))).limit(1);
  if (!file || file.content === "") throw createError({ statusCode: 404, statusMessage: "No se encontró la evidencia solicitada." });
  if (file.content === null) throw createError({ statusCode: 409, statusMessage: "Descarga el archivo desde el expediente o desde los avisos de Auditoría." });
  if (scope.part !== undefined) setResponseHeader(event, "X-Evidence-Parts", String(Math.ceil(file.length / partCharacters)));
  setResponseHeader(event, "Content-Type", "application/octet-stream");
  setResponseHeader(event, "X-Content-Type-Options", "nosniff");
  setResponseHeader(event, "Cross-Origin-Resource-Policy", "same-origin");
  setResponseHeader(event, "Content-Disposition", `attachment; filename="${file.name.replace(/[^A-Za-z0-9._-]/g, "_")}"`);
  return Buffer.from(file.content, "base64");
});
