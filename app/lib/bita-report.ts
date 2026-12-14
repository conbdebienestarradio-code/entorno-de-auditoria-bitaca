export type BitaReportSummary = {
  id: string;
  fileName: string;
  extractedScore: string | null;
  finalScore: string | null;
  scoreStatus: string;
  uploadedAt: string;
  reviewedAt: string | null;
};

export function formatBitaReportScore(score: string | null) {
  return score === "64" ? "64 / Desarrollada" : score;
}

export async function uploadBitaReport(organizationId: string, file: File) {
  const formData = new FormData();
  formData.set("report", file);
  const response = await fetch(`/api/organizations/${encodeURIComponent(organizationId)}/bita-report`, {
    method: "POST",
    credentials: "same-origin",
    body: formData,
  });
  const payload = await response.json().catch(() => null) as { report?: BitaReportSummary; statusMessage?: string; message?: string } | null;
  if (!response.ok || !payload?.report) {
    throw new Error(payload?.statusMessage ?? payload?.message ?? "No se pudo cargar el reporte.");
  }
  return payload.report;
}
