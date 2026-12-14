import { and, count, eq } from "drizzle-orm";
import { assertBodySize, createError, defineEventHandler, readValidatedBody } from "h3";
import { z } from "zod";

import { getDb, schema } from "../../db";
import { activeAssignment, evidenceRound, evidenceScope, requireEvidenceReviewer } from "../../dossier-evidence";

const inputs = evidenceScope.extend({
  status: z.enum(["en_revision", "correcciones", "aprobado"]),
  round: z.number().int().min(0).max(2147483647),
  fileCount: z.number().int().positive(),
  note: z.string().trim().max(1000).optional(),
});

export default defineEventHandler(async (event) => {
  await requireEvidenceReviewer(event, true);
  assertBodySize(event, 16 * 1024);
  const { organizationId, dossierId, requirementId, status, round, fileCount, note } = await readValidatedBody(event, inputs);
  const { dossiers, dossierRequirements, requirements, dossierEvidence, dossierEvidenceReviews } = schema;
  return getDb().transaction(async (tx) => {
    const [assignment] = await tx.select({ dossierId: dossierRequirements.dossierId }).from(dossierRequirements)
      .innerJoin(requirements, eq(requirements.id, dossierRequirements.requirementId))
      .innerJoin(dossiers, eq(dossiers.id, dossierRequirements.dossierId))
      .where(and(eq(dossiers.organizationId, organizationId), activeAssignment(dossierId, requirementId)))
      .for("update", { of: dossierRequirements });
    if (!assignment) throw createError({ statusCode: 404, statusMessage: "Este requisito no está solicitado en el expediente." });

    const [review] = await tx.select().from(dossierEvidenceReviews)
      .where(and(eq(dossierEvidenceReviews.dossierId, dossierId), eq(dossierEvidenceReviews.requirementId, requirementId)));
    const currentRound = review?.round ?? 0;
    const [files] = await tx.select({ count: count() }).from(dossierEvidence).where(evidenceRound(dossierId, requirementId, currentRound));
    const currentStatus = review?.status ?? (files.count ? "cargado" : "pendiente");
    if (round !== currentRound || files.count !== fileCount || currentStatus !== (status === "en_revision" ? "cargado" : "en_revision")) {
      throw createError({ statusCode: 409, statusMessage: "El envío o su estado cambió. Consulta el requisito antes de continuar." });
    }

    const decision = { status, note: status === "correcciones" ? note || null : null };
    await tx.insert(dossierEvidenceReviews).values({ dossierId, requirementId, round, ...decision }).onConflictDoUpdate({
      target: [dossierEvidenceReviews.dossierId, dossierEvidenceReviews.requirementId],
      set: decision,
    });
    return { ok: true };
  });
});
