export type PaymentProof = {
  id: string;
  paymentType: "application" | "certification";
  amount: string;
  fileName: string;
  status: string;
  submittedBy: string;
  submittedAt: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  notificationStatus: string;
};

async function readPayload<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => null) as (T & { statusMessage?: string; message?: string }) | null;
  if (!response.ok || !payload) throw new Error(payload?.statusMessage ?? payload?.message ?? "No se pudo completar la operación.");
  return payload;
}

export async function getPaymentProofs(organizationId: string) {
  return readPayload<{ proofs: PaymentProof[] }>(await fetch(`/api/organizations/${encodeURIComponent(organizationId)}/payment-proofs`, { credentials: "same-origin", cache: "no-store" }));
}

export async function uploadPaymentProof(organizationId: string, paymentType: PaymentProof["paymentType"], file: File) {
  const formData = new FormData();
  formData.set("paymentType", paymentType);
  formData.set("proof", file);
  return readPayload<{ proof: PaymentProof }>(await fetch(`/api/organizations/${encodeURIComponent(organizationId)}/payment-proofs`, { method: "POST", credentials: "same-origin", body: formData }));
}

export async function reviewPaymentProof(proofId: string, status: "validado" | "rechazado", note: string) {
  return readPayload<{ proof: Pick<PaymentProof, "id" | "status" | "reviewedAt" | "reviewNote"> }>(await fetch(`/api/payment-proofs/${encodeURIComponent(proofId)}/review`, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status, note }) }));
}

export async function setPaymentAvailability(organizationId: string, paymentType: PaymentProof["paymentType"], enabled: boolean) {
  return readPayload<{ paymentType: PaymentProof["paymentType"]; status: string }>(await fetch(`/api/organizations/${encodeURIComponent(organizationId)}/payment-availability`, { method: "PUT", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentType, enabled }) }));
}

export async function getPaymentMailSettings() {
  return readPayload<{ recipientEmail: string; senderEmail: string; apiKeyConfigured: boolean }>(await fetch("/api/payment-settings", { credentials: "same-origin", cache: "no-store" }));
}

export async function savePaymentMailSettings(settings: { recipientEmail: string; senderEmail: string; resendApiKey: string }) {
  return readPayload<{ recipientEmail: string; senderEmail: string; apiKeyConfigured: boolean }>(await fetch("/api/payment-settings", { method: "PUT", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings) }));
}
