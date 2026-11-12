export type RifDocumentSummary = {
  id: string;
  fileName: string;
  uploadedAt: string;
};

export async function uploadRifDocument(organizationId: string, file: File) {
  const formData = new FormData();
  formData.set("rif", file);
  const response = await fetch(`/api/organizations/${encodeURIComponent(organizationId)}/rif-document`, {
    method: "POST",
    credentials: "same-origin",
    body: formData,
  });
  const payload = await response.json().catch(() => null) as { document?: RifDocumentSummary; statusMessage?: string; message?: string } | null;
  if (!response.ok || !payload?.document) {
    throw new Error(payload?.statusMessage ?? payload?.message ?? "No se pudo cargar el PDF del RIF.");
  }
  return payload.document;
}
