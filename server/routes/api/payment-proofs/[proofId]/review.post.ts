import { and, eq } from "drizzle-orm";
import { createError, defineEventHandler, getRouterParam, readBody, setResponseHeader } from "h3";

import { getDb, schema } from "../../../../db";
import { requirePaymentActor } from "../../../../payment-access";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  const { email, roles } = await requirePaymentActor(event, true);
  if (!roles.includes("admin") && !roles.includes("auditor")) throw createError({ statusCode: 403, statusMessage: "Solo CBDB puede revisar los pagos." });
  const proofId = getRouterParam(event, "proofId");
  if (!proofId) throw createError({ statusCode: 400, statusMessage: "Falta el comprobante." });
  const body = await readBody(event) as { status?: unknown; note?: unknown };
  const status = body.status;
  const note = body.note;
  if ((status !== "validado" && status !== "rechazado") || typeof note !== "string" || note.length > 1000) {
    throw createError({ statusCode: 400, statusMessage: "La decisión o la nota de revisión no son válidas." });
  }
  if (status === "rechazado" && !note.trim()) throw createError({ statusCode: 400, statusMessage: "Indica el motivo del rechazo." });
  const db = getDb();
  const [proof] = await db.update(schema.paymentProofs).set({ status, reviewedBy: email, reviewedAt: new Date().toISOString(), reviewNote: note.trim() || null })
    .where(and(eq(schema.paymentProofs.id, proofId), eq(schema.paymentProofs.status, "pendiente_revision")))
    .returning({ id: schema.paymentProofs.id, dossierId: schema.paymentProofs.dossierId, paymentType: schema.paymentProofs.paymentType, status: schema.paymentProofs.status, reviewedAt: schema.paymentProofs.reviewedAt, reviewNote: schema.paymentProofs.reviewNote });
  if (!proof) throw createError({ statusCode: 409, statusMessage: "El comprobante ya fue revisado o no existe." });
  if (proof.paymentType === "application") {
    await db.update(schema.dossiers).set({ applicationPaymentStatus: proof.status, updatedAt: new Date().toISOString() }).where(eq(schema.dossiers.id, proof.dossierId));
  } else {
    await db.update(schema.dossiers).set({ certificationPaymentStatus: proof.status, updatedAt: new Date().toISOString() }).where(eq(schema.dossiers.id, proof.dossierId));
  }
  return { proof };
});
