import { useEffect, useState, type FormEvent } from "react";
import { useActionMutation } from "@agent-native/core/client/hooks";

import { formatBitaReportScore, uploadBitaReport, type BitaReportSummary } from "@/lib/bita-report";

type Props = {
  organizationId: string;
  report: BitaReportSummary | null;
  canReview: boolean;
  canUpload: boolean;
  uploadOnly?: boolean;
  alreadyUploaded?: boolean;
  onUpdated: () => void;
};

export default function BitaReportPanel({ organizationId, report, canReview, canUpload, uploadOnly = false, alreadyUploaded = false, onUpdated }: Props) {
  const [currentReport, setCurrentReport] = useState(report);
  const [file, setFile] = useState<File | null>(null);
  const [finalScore, setFinalScore] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const reviewReport = useActionMutation("review-bita-report");

  useEffect(() => setCurrentReport(report), [report]);

  const handleUpload = async () => {
    if (!file || isUploading) return;
    setError("");
    setNotice("");
    setIsUploading(true);
    try {
      const savedReport = await uploadBitaReport(organizationId, file);
      setCurrentReport(savedReport);
      setFile(null);
      setNotice(savedReport.extractedScore === null ? "Reporte guardado. No se detectó un puntaje; Auditoría puede revisar el PDF." : "Reporte guardado. Ya puedes consultar el puntaje detectado en Inicio.");
      onUpdated();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "No se pudo cargar el reporte.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleReview = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!currentReport) return;
    setError("");
    setNotice("");
    try {
      const result = await reviewReport.mutateAsync({ reportId: currentReport.id, finalScore: Number(finalScore) });
      setCurrentReport((current) => current ? { ...current, finalScore: result.report.finalScore, scoreStatus: result.report.scoreStatus, reviewedAt: result.report.reviewedAt } : current);
      setFinalScore("");
      setNotice("Puntaje final de auditoría guardado.");
      onUpdated();
    } catch {
      setError("No se pudo guardar el puntaje final.");
    }
  };

  return <section className="panel bita-report-panel">
    <div className="panel-heading"><div><div className="eyebrow">EVALUACIÓN DE IMPACTO</div><h2>Reporte de Bítaca</h2><p>El puntaje del reporte y el resultado final de auditoría se conservan por separado.</p></div></div>
    {uploadOnly && (alreadyUploaded || currentReport) ? <p className="bita-dashboard-empty">El informe de Bítaca ya está cargado en el expediente.</p> : currentReport ? <>
      <div className="bita-score-grid">
        <div><span>PUNTAJE DEL REPORTE</span><strong>{formatBitaReportScore(currentReport.extractedScore) ?? "No detectado"}</strong><small>{currentReport.scoreStatus === "validado" ? "Validado por Auditoría" : "Pendiente de revisión del Auditor"}</small></div>
        <div><span>PUNTAJE FINAL DE AUDITORÍA</span><strong>{currentReport.finalScore ?? "Pendiente"}</strong><small>{currentReport.reviewedAt ? `Validado ${new Date(currentReport.reviewedAt).toLocaleDateString("es")}` : "Aún no validado"}</small></div>
      </div>
      <a className="bita-report-link" href={`/api/organizations/${encodeURIComponent(organizationId)}/bita-report`} target="_blank" rel="noreferrer">Abrir PDF privado · {currentReport.fileName}</a>
      {canReview && currentReport.scoreStatus !== "validado" && <form className="bita-score-review" onSubmit={handleReview}><label htmlFor={`bita-final-score-${organizationId}`}>Puntaje final después de auditoría<input id={`bita-final-score-${organizationId}`} type="number" min="0" step="0.01" required value={finalScore} onChange={(event) => setFinalScore(event.target.value)} placeholder="Ingresa el puntaje validado" /></label><button className="primary-button small" type="submit" disabled={reviewReport.isPending}>{reviewReport.isPending ? "Guardando…" : "Guardar puntaje final"}</button></form>}
    </> : canUpload ? <div className="bita-report-upload">
      <p>Puedes cargar el informe después de registrar la empresa. Adjunta el PDF original de Bítaca con texto seleccionable para extraer el puntaje y mostrarlo en Inicio. Si no se detecta automáticamente, Auditoría puede revisar el PDF.</p>
      <label htmlFor={`bita-report-file-${organizationId}`}>Reporte de evaluación <span>(PDF, máximo 8 MB)</span><input id={`bita-report-file-${organizationId}`} type="file" accept="application/pdf,.pdf" disabled={isUploading} onChange={(event) => { setFile(event.target.files?.[0] ?? null); setError(""); }} /></label>
      <button className="primary-button small" type="button" disabled={!file || isUploading} onClick={handleUpload}>{isUploading ? "Cargando…" : "Cargar reporte"}</button>
    </div> : <p className="bita-dashboard-empty">El reporte está pendiente. Solo una persona autorizada para este expediente puede cargarlo.</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {notice && <p className="bita-report-notice" role="status">{notice}</p>}
  </section>;
}
