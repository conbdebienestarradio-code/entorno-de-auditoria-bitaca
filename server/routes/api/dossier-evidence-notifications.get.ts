import { and, asc, count, desc, eq, isNull } from "drizzle-orm";
import { defineEventHandler, getValidatedQuery } from "h3";
import { z } from "zod";

import { getDb, schema } from "../../db";
import { requireEvidenceReviewer, reviewableEvidence } from "../../dossier-evidence";

const inputs = z.object({ organizationId: z.uuid().optional() });

export async function getEvidenceNotifications(email: string, authUserId: string, organizationId?: string) {
  const db = getDb();
  const reads = schema.dossierEvidenceNotificationReads;
  const evidence = reviewableEvidence().as("reviewable_evidence");
  const unread = and(eq(reads.evidenceId, evidence.id), eq(reads.authUserId, authUserId));
  const [companies, files] = await Promise.all([
    db.select({ id: evidence.organizationId, name: evidence.organizationName, pending: count() })
      .from(evidence).leftJoin(reads, unread).where(isNull(reads.evidenceId))
      .groupBy(evidence.organizationId, evidence.organizationName).orderBy(asc(evidence.organizationName)),
    organizationId ? db.select({ id: evidence.id, dossierId: evidence.dossierId, requirementId: evidence.requirementId, requirementCode: evidence.requirementCode, requirementTitle: evidence.requirementTitle, area: evidence.area, fileName: evidence.fileName, round: evidence.round })
      .from(evidence).leftJoin(reads, unread).where(and(eq(evidence.organizationId, organizationId), isNull(reads.evidenceId)))
      .orderBy(desc(evidence.uploadedAt), desc(evidence.id)).limit(50) : [],
  ]);
  return { email, userId: authUserId, organizationId, companies, files };
}

export default defineEventHandler(async (event) => {
  const session = await requireEvidenceReviewer(event);
  const { organizationId } = await getValidatedQuery(event, inputs);
  return getEvidenceNotifications(session.email, session.authUserId, organizationId);
});
