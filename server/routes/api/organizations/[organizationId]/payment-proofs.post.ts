import { and, eq } from "drizzle-orm";
import { createError, defineEventHandler, getRequestHeader, getRouterParam, readFormData, setResponseHeader } from "h3";

import { getDb, schema } from "../../../../db";
import { requirePaymentActor, requirePaymentOrganizationAccess } from "../../../../payment-access";
import { getPaymentMailConfiguration, sendPaymentProofEmail } from "../../../../payment-mail";

const MAX_FILE_SIZE = 8 * 1024 * 1024;
const MAX_REQUEST_SIZE = MAX_FILE_SIZE + 512 * 1024;
const allowedTypes = new Map([
  ["application/pdf", "pdf"],
  ["image/jpeg", "jpeg"],
  ["image/png", "png"],
]);

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  const { email, roles } = await requirePaymentActor(event, true);
  const organizationId = getRouterParam(event, "organizationId");
  if (!organizationId) throw createError({ statusCode: 400, statusMessage: "Falta la organización." });
  const organization = await requirePaymentOrganizationAccess(organizationId, email, roles);
  const contentLength = Number(getRequestHeader(event, "content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_SIZE) throw createError({ statusCode: 413, statusMessage: "El comprobante no puede superar 8 MB." });
  const formData = await readFormData(event);
  const paymentType = formData.get("paymentType");
  const file = formData.get("proof");
  if (paymentType !== "application" && paymentType !== "certification") throw createError({ statusCode: 400, statusMessage: "Selecciona un concepto de pago válido." });
  if (!(file instanceof File) || file.size === 0 || file.size > MAX_FILE_SIZE) throw createError({ statusCode: 400, statusMessage: "Adjunta un PDF, JPG o PNG de hasta 8 MB." });
  const extension = allowedTypes.get(file.type);
  if (!extension) throw createError({ statusCode: 400, statusMessage: "El formato del comprobante debe ser PDF, JPG o PNG." });
  const buffer = Buffer.from(await file.arrayBuffer());
  const isValidSignature = extension === "pdf"
    ? buffer.subarray(0, 5).toString("ascii") === "%PDF-"
    : extension === "jpeg"
      ? buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
      : buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (!isValidSignature) throw createError({ statusCode: 400, statusMessage: "El contenido del archivo no coincide con su formato." });

  const db = getDb();
  const [dossier] = await db.select().from(schema.dossiers).where(eq(schema.dossiers.organizationId, organizationId)).limit(1);
  if (!dossier) throw createError({ statusCode: 409, statusMessage: "El expediente aún no está habilitado para pagos." });
  const currentStatus = paymentType === "application" ? dossier.applicationPaymentStatus : dossier.certificationPaymentStatus;
  if (currentStatus === "no_habilitado") throw createError({ statusCode: 409, statusMessage: "Este concepto de pago todavía no está habilitado por CBDB." });
  if (currentStatus === "validado") throw createError({ statusCode: 409, statusMessage: "Este concepto de pago ya fue validado." });
  const [tariffs] = await db.select({ currency: schema.certificationTariffs.publishedCurrency, ranges: schema.certificationTariffs.publishedRanges }).from(schema.certificationTariffs).where(eq(schema.certificationTariffs.id, "current")).limit(1);
  const revenue = organization.annualRevenue ? Number(organization.annualRevenue) : Number.NaN;
  const range = Number.isFinite(revenue) ? tariffs?.ranges?.find((item) => revenue >= item.minimumRevenue && (item.maximumRevenue === null || revenue <= item.maximumRevenue)) : undefined;
  const amount = paymentType === "application" ? range?.applicationFee : range?.annualCertificationFee;
  const currencyValue = tariffs?.currency;
  if (!range || !amount || amount <= 0 || !currencyValue) throw createError({ statusCode: 409, statusMessage: "No hay un costo publicado para los ingresos de esta organización." });
  const amountValue = String(amount);
  const pendingProof = await db.select({ id: schema.paymentProofs.id }).from(schema.paymentProofs).where(and(eq(schema.paymentProofs.dossierId, dossier.id), eq(schema.paymentProofs.paymentType, paymentType), eq(schema.paymentProofs.status, "pendiente_revision"))).limit(1);
  if (pendingProof.length) throw createError({ statusCode: 409, statusMessage: "Ya hay un comprobante pendiente de revisión para este concepto." });

  const id = crypto.randomUUID();
  const fileName = file.name.replace(/[^\p{L}\p{N}._-]+/gu, "_").slice(0, 120) || `comprobante.${extension}`;
  const fileBase64 = buffer.toString("base64");
  const [proof] = await db.insert(schema.paymentProofs).values({
    id,
    organizationId,
    dossierId: dossier.id,
    paymentType,
    amount: amountValue,
    fileName,
    fileContentType: file.type,
    fileBase64,
    submittedBy: email,
  }).returning({ id: schema.paymentProofs.id, paymentType: schema.paymentProofs.paymentType, amount: schema.paymentProofs.amount, fileName: schema.paymentProofs.fileName, status: schema.paymentProofs.status, submittedAt: schema.paymentProofs.submittedAt });
  await db.update(schema.dossiers).set({ [paymentType === "application" ? "applicationPaymentStatus" : "certificationPaymentStatus"]: "pendiente_revision", updatedAt: new Date().toISOString() }).where(eq(schema.dossiers.id, dossier.id));

  let notificationStatus = "fallido";
  try {
    const settings = await getPaymentMailConfiguration();
    if (!settings.senderEmail) throw new Error("El remitente institucional no está configurado.");
    await sendPaymentProofEmail({ from: settings.senderEmail, to: settings.recipientEmail, organizationName: organization.name, paymentLabel: paymentType === "application" ? "aplicación" : "certificación", amount: amountValue, currency: currencyValue, fileName, fileContentType: file.type, fileBase64 });
    notificationStatus = "enviado";
  } catch (error) {
    console.error("[payment-proof] Notification failed", { proofId: id, reason: error instanceof Error ? error.message : "unknown" });
  }
  await db.update(schema.paymentProofs).set({ notificationStatus, ...(notificationStatus === "enviado" ? { notificationSentAt: new Date().toISOString() } : {}) }).where(eq(schema.paymentProofs.id, id));
  return { proof: { ...proof, notificationStatus } };
});
