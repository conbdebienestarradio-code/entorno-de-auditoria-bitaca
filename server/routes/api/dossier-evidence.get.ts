import { and, eq } from "drizzle-orm";
import { createError, defineEventHandler, getValidatedQuery, setResponseHeader } from "h3";
import { z } from "zod";

import { getDb, schema } from "../../db";
import { activeAssignment, evidenceScope, requireEvidenceAccess } from "../../dossier-evidence";

const inputs = evidenceScope.extend({ id: z.uuid() });

export default defineEventHandler(async (event) => {
  const scope = await getValidatedQuery(event, inputs);
  await requireEvidenceAccess(event, scope);
  const { dossierEvidence, dossierRequirements, requirements } = schema;
  const [file] = await getDb().select({ name: dossierEvidence.fileName, content: dossierEvidence.fileBase64 }).from(dossierEvidence)
    .innerJoin(dossierRequirements, and(eq(dossierRequirements.dossierId, dossierEvidence.dossierId), eq(dossierRequirements.requirementId, dossierEvidence.requirementId)))
    .innerJoin(requirements, eq(requirements.id, dossierRequirements.requirementId))
    .where(and(eq(dossierEvidence.id, scope.id), activeAssignment(scope.dossierId, scope.requirementId))).limit(1);
  if (!file) throw createError({ statusCode: 404, statusMessage: "No se encontró la evidencia solicitada." });
  setResponseHeader(event, "Content-Type", "application/octet-stream");
  setResponseHeader(event, "X-Content-Type-Options", "nosniff");
  setResponseHeader(event, "Cross-Origin-Resource-Policy", "same-origin");
  setResponseHeader(event, "Content-Disposition", `attachment; filename="${file.name.replace(/[^A-Za-z0-9._-]/g, "_")}"`);
  return Buffer.from(file.content, "base64");
});
