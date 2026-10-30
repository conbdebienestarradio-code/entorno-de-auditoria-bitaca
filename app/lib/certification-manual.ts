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

export async function uploadCertificationManual(file: File): Promise<CertificationManualUploadResult> {
  const formData = new FormData();
  formData.set("manual", file);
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
