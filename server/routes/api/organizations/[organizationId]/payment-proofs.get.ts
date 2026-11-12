import { asc, eq } from "drizzle-orm";
import { createError, defineEventHandler, getRouterParam, setResponseHeader } from "h3";

import { getDb, schema } from "../../../../db";
import { requirePaymentActor, requirePaymentOrganizationAccess } from "../../../../payment-access";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  const { email, roles } = await requirePaymentActor(event);
  const organizationId = getRouterParam(event, "organizationId");
  if (!organizationId) throw createError({ statusCode: 400, statusMessage: "Falta la organización." });
  await requirePaymentOrganizationAccess(organizationId, email, roles, "read");
  const proofs = await getDb()
    .select({ id: schema.paymentProofs.id, paymentType: schema.paymentProofs.paymentType, amount: schema.paymentProofs.amount, fileName: schema.paymentProofs.fileName, status: schema.paymentProofs.status, submittedBy: schema.paymentProofs.submittedBy, submittedAt: schema.paymentProofs.submittedAt, reviewedBy: schema.paymentProofs.reviewedBy, reviewedAt: schema.paymentProofs.reviewedAt, reviewNote: schema.paymentProofs.reviewNote, notificationStatus: schema.paymentProofs.notificationStatus })
    .from(schema.paymentProofs)
    .where(eq(schema.paymentProofs.organizationId, organizationId))
    .orderBy(asc(schema.paymentProofs.submittedAt));
  return { proofs };
});
