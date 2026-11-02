import { eq } from "drizzle-orm";
import { createError, defineEventHandler, getRouterParam, setResponseHeader } from "h3";

import { getDb, schema } from "../../../db";
import { requirePaymentActor, requirePaymentOrganizationAccess } from "../../../payment-access";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  setResponseHeader(event, "X-Content-Type-Options", "nosniff");
  setResponseHeader(event, "Cross-Origin-Resource-Policy", "same-origin");
  const { email, roles } = await requirePaymentActor(event);
  const proofId = getRouterParam(event, "proofId");
  if (!proofId) throw createError({ statusCode: 400, statusMessage: "Falta el comprobante." });
  const [proof] = await getDb().select({ organizationId: schema.paymentProofs.organizationId, fileName: schema.paymentProofs.fileName, fileContentType: schema.paymentProofs.fileContentType, fileBase64: schema.paymentProofs.fileBase64 }).from(schema.paymentProofs).where(eq(schema.paymentProofs.id, proofId)).limit(1);
  if (!proof) throw createError({ statusCode: 404, statusMessage: "No se encontró el comprobante." });
  await requirePaymentOrganizationAccess(proof.organizationId, email, roles, "read");
  const safeFileName = proof.fileName.replace(/[^A-Za-z0-9._-]/g, "_");
  setResponseHeader(event, "Content-Type", proof.fileContentType);
  setResponseHeader(event, "Content-Disposition", `attachment; filename="${safeFileName}"`);
  return Buffer.from(proof.fileBase64, "base64");
});
