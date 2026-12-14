import { eq, sql } from "drizzle-orm";
import { assertBodySize, defineEventHandler, readValidatedBody } from "h3";
import { z } from "zod";

import { getDb, schema } from "../../db";
import { requireEvidenceReviewer, reviewableEvidence } from "../../dossier-evidence";

const inputs = z.object({ evidenceId: z.uuid() });

export default defineEventHandler(async (event) => {
  const session = await requireEvidenceReviewer(event, true);
  assertBodySize(event, 1024);
  const { evidenceId } = await readValidatedBody(event, inputs);
  const evidence = reviewableEvidence(eq(schema.dossierEvidence.id, evidenceId)).as("reviewable_evidence");
  const db = getDb();
  await db.insert(schema.dossierEvidenceNotificationReads).select(
    db.select({ authUserId: sql<string>`${session.authUserId}`.as("auth_user_id"), evidenceId: evidence.id }).from(evidence),
  ).onConflictDoNothing();
  return { ok: true };
});
