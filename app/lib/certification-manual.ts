export type CertificationManualDraft = {
  draftFileName: string | null;
  draftUploadedAt: string | null;
};

export async function uploadCertificationManual(file: File) {
  const formData = new FormData();
  formData.set("manual", file);
  const response = await fetch("/api/certification-manual", {
    method: "POST",
    credentials: "same-origin",
    body: formData,
  });
  const payload = await response.json().catch(() => null) as { draft?: CertificationManualDraft; statusMessage?: string; message?: string } | null;
  if (!response.ok || !payload?.draft) {
    throw new Error(payload?.statusMessage ?? payload?.message ?? "No se pudo guardar el manual.");
  }
  return payload.draft;
}
