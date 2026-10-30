export type CertificationManualSection = { id: string; title: string; body: string };
export type CertificationManualDraft = {
  draftFileName: string | null;
  draftUploadedAt: string | null;
  draftTitle: string;
  draftCode: string;
  draftVersion: string;
  draftStatus: string;
  draftSections: CertificationManualSection[];
  draftContentUpdatedBy: string | null;
  draftContentUpdatedAt: string | null;
};
export type CertificationManualUploadResult = {
  draft: CertificationManualDraft;
  extraction: { pageCount: number; pagesWithText: number; sectionCount: number; warning: string | null };
};

async function saveCertificationManual(formData: FormData): Promise<CertificationManualUploadResult> {
  const response = await fetch("/api/certification-manual", {
    method: "POST",
    credentials: "same-origin",
    body: formData,
  });
  const payload = await response.json().catch(() => null) as (CertificationManualUploadResult & { statusMessage?: string; message?: string }) | null;
  if (!response.ok || !payload?.draft || !payload.extraction) {
    throw new Error(payload?.statusMessage ?? payload?.message ?? "No se pudo guardar el manual.");
  }
  return payload;
}

export function uploadCertificationManual(file: File) {
  const formData = new FormData();
  formData.set("manual", file);
  return saveCertificationManual(formData);
}

export function reextractCertificationManual() {
  const formData = new FormData();
  formData.set("action", "reextract");
  return saveCertificationManual(formData);
}
