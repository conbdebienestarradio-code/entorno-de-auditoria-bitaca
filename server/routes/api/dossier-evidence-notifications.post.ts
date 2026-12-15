import { and, eq } from "drizzle-orm";
import { assertBodySize, createError, defineEventHandler, readValidatedBody } from "h3";
import { z } from "zod";

import { getDb, schema } from "../../db";
import { requireEvidenceReviewer, reviewableEvidence } from "../../dossier-evidence";

const inputs = z.object({ evidenceId: z.uuid() });

export default defineEventHandler(async (event) => {
  const session = await requireEvidenceReviewer(event, true);
  assertBodySize(event, 1024);
  const { evidenceId } = await readValidatedBody(event, inputs);
  const { dossierEvidence, dossierRequirements, dossierEvidenceReviews: reviews, dossierEvidenceNotificationReads: reads } = schema;
  return getDb().transaction(async (tx) => {
    const [file] = await reviewableEvidence(eq(dossierEvidence.id, evidenceId), tx).for("update", { of: dossierRequirements });
    if (!file) throw createError({ statusCode: 404, statusMessage: "El aviso de evidencia ya no está disponible." });
    const { dossierId, requirementId, round } = file;
    const [review] = await tx.select({ status: reviews.status, round: reviews.round }).from(reviews)
      .where(and(eq(reviews.dossierId, dossierId), eq(reviews.requirementId, requirementId)));
    const currentRound = review?.round ?? 0;
    if (round === currentRound && (!review || review.status === "cargado")) {
      await tx.insert(reviews).values({ dossierId, requirementId, round, status: "en_revision" }).onConflictDoUpdate({
        target: [reviews.dossierId, reviews.requirementId],
        set: { status: "en_revision", note: null },
      });
    }
    await tx.insert(reads).values({ authUserId: session.authUserId, evidenceId }).onConflictDoNothing();
    return { ok: true };
  });
});
