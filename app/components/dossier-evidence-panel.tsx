import { recheckSessionAfterUnauthorized } from "@agent-native/core/client/use-session";
import { useId, useState, type FormEvent } from "react";

import type { getCertificationDashboard } from "../../actions/get-certification-dashboard";
import { evidenceBytesPerMb, evidenceLimitMb, evidencePartBytes, evidenceRequestBytes } from "../lib/dossier-evidence";
import DossierEvidenceDownload from "./dossier-evidence-download";
import DossierComments from "./dossier-comments";

type Dashboard = Awaited<ReturnType<typeof getCertificationDashboard>>;
type Requirement = Dashboard["requirements"][number];
const statusLabels = {
  pendiente: "Pendiente de carga",
  cargado: "Cargado",
  en_revision: "En revisión",
  correcciones: "Correcciones solicitadas",
  aprobado: "Aprobado",
};

export function DossierEvidenceStatus({ review, hasFiles }: { review: Requirement["evidenceReview"]; hasFiles: boolean }) {
  const status = review?.status ?? (hasFiles ? "cargado" : "pendiente");
  return <span className="dossier-evidence-status" data-status={status}>{statusLabels[status]}</span>;
}

export default function DossierEvidencePanel({ accountId, organizationId, dossierId, requirement, files, canUpload, canReview, onUpdated }: {
  accountId: string;
  organizationId: string;
  dossierId: string;
  requirement: Requirement;
  files: Dashboard["evidenceFiles"];
  canUpload: boolean;
  canReview: boolean;
  onUpdated: () => Promise<unknown>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showCorrectionForm, setShowCorrectionForm] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const formId = useId();
  const maxMb = evidenceLimitMb(requirement.id, requirement.maxFileSizeMb);
  const selectedSize = selectedFile && new Intl.NumberFormat("es", { maximumFractionDigits: 2 }).format(Math.ceil(selectedFile.size / evidenceBytesPerMb * 100) / 100);
  const fileError = selectedFile?.size === 0
    ? "El archivo está vacío. Selecciona otro archivo."
    : selectedFile && selectedFile.size > maxMb * evidenceBytesPerMb
      ? `El archivo supera el límite de ${maxMb} MB. Reduce su tamaño o selecciona otro archivo.`
      : "";
  const scope = { organizationId, dossierId, requirementId: requirement.id };
  const path = `/api/dossier-evidence?${new URLSearchParams(scope)}`;
  const review = requirement.evidenceReview;
  const status = review?.status ?? (files.length ? "cargado" : "pendiente");
  const round = review?.round ?? 0;
  const currentFiles = files.filter((file) => file.round === round);
  const pastFiles = files.filter((file) => file.round < round);
  const needsCorrection = status === "correcciones";
  const openForUpload = status === "pendiente" || status === "cargado" || needsCorrection;
  const canAttach = needsCorrection || currentFiles.length < requirement.maxFiles;

  async function post(url: string, request: RequestInit, isUpload = false) {
    const response = await fetch(url, { ...request, method: "POST" });
    if (response.status === 401) recheckSessionAfterUnauthorized();
    if (response.ok) return;
    if (response.status === 409) await onUpdated();
    if (response.status === 413 && isUpload) {
      throw new Error("El servidor rechazó el archivo por su tamaño. Reduce su tamaño e inténtalo de nuevo.");
    }
    const payload = response.status < 500 ? await response.json().catch(() => null) : null;
    throw new Error(payload?.statusMessage ?? payload?.message ?? (isUpload ? "No se pudo enviar el archivo a revisión. Inténtalo de nuevo." : "No se pudo guardar el cambio."));
  }

  async function submit(save: () => Promise<void>, successMessage: string, onSuccess?: () => void) {
    if (pending) return;
    setPending(true);
    setError("");
    setNotice("");
    try {
      await save();
      onSuccess?.();
      await onUpdated();
      setNotice(successMessage);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo guardar el cambio.");
    } finally {
      setPending(false);
    }
  }

  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedFile || fileError) return;
    const form = event.currentTarget;
    const url = `${path}&round=${needsCorrection ? round + 1 : round}`;
    const headers = { "X-Evidence-Name": encodeURIComponent(selectedFile.name) };
    void submit(async () => {
      if (selectedFile.size <= evidenceRequestBytes) {
        await post(url, { headers, body: selectedFile }, true);
        return;
      }
      const uploadId = crypto.randomUUID();
      for (let part = 0, start = 0; start < selectedFile.size; part++, start += evidencePartBytes) {
        const body = selectedFile.slice(start, start + evidencePartBytes);
        await post(`${url}&uploadId=${uploadId}&part=${part}&totalBytes=${selectedFile.size}`, { headers, body }, true);
      }
    }, needsCorrection ? "Corrección cargada. Auditoría recibió un nuevo aviso." : "Evidencia cargada. Auditoría recibió un aviso.", () => {
      form.reset();
      setSelectedFile(null);
    });
  }

  function decide(status: "en_revision" | "aprobado" | "correcciones", note?: string) {
    void submit(() => post("/api/dossier-evidence-review", {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...scope, status, round, fileCount: currentFiles.length, note }),
    }), {
      en_revision: "El requisito está en revisión.",
      aprobado: "Requisito aprobado.",
      correcciones: "Correcciones solicitadas. La empresa ya puede cargar una nueva versión.",
    }[status], () => setShowCorrectionForm(false));
  }

  const fileLink = (file: Dashboard["evidenceFiles"][number]) => <DossierEvidenceDownload path={`${path}&id=${encodeURIComponent(file.id)}`} requirementId={requirement.id} fileName={file.fileName} />;

  return <section className="evidence-slot dossier-evidence" aria-label={`Evidencias de ${requirement.code}`} aria-busy={pending}>
    {currentFiles.length ? <ul className="dossier-access-list" aria-label={needsCorrection ? "Archivos por corregir" : "Archivos del envío actual"}>
      {currentFiles.map((file) => <li key={file.id}>{fileLink(file)}<small>{needsCorrection ? "Por corregir" : round > 0 ? `Corrección ${round}` : "Envío inicial"}</small></li>)}
    </ul> : <p>Todavía no hay evidencias cargadas.</p>}
    {pastFiles.length > 0 && <details className="dossier-evidence-history"><summary>Versiones anteriores ({pastFiles.length})</summary><ul className="dossier-access-list">
      {pastFiles.map((file) => <li key={file.id}>{fileLink(file)}<small>{file.round > 0 ? `Corrección ${file.round}` : "Envío inicial"}</small></li>)}
    </ul></details>}
    {needsCorrection && <div className="dossier-evidence-correction"><strong>Correcciones solicitadas</strong>{review?.note && <p>{review.note}</p>}<p>{canUpload ? "Adjunta una nueva versión para que Auditoría vuelva a revisarla." : "En espera de que la empresa cargue una nueva versión."}</p></div>}
    {canUpload && openForUpload && (canAttach ? <form className="dossier-evidence-form" onSubmit={upload}>
      <label htmlFor={`${formId}-evidence`}>{needsCorrection ? "Cargar archivo corregido" : "Adjuntar evidencia"}</label>
      <input id={`${formId}-evidence`} name="evidence" type="file" accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png" required disabled={pending}
        aria-invalid={Boolean(fileError)} aria-describedby={`${formId}-file-help${fileError ? ` ${formId}-file-error` : ""}`}
        onChange={(event) => {
          setSelectedFile(event.currentTarget.files?.[0] ?? null);
          setNotice("");
          setError("");
        }} />
      <small id={`${formId}-file-help`}>{requirement.acceptedFormats} · Hasta {maxMb} MB por archivo{selectedSize && <> · Tamaño seleccionado: {selectedSize} MB</>}</small>
      {fileError && <p id={`${formId}-file-error`} className="form-error" role="alert">{fileError}</p>}
      <button className="primary-button small" type="submit" disabled={pending || !selectedFile || Boolean(fileError)}>{pending ? "Cargando…" : needsCorrection ? "Enviar corrección" : "Enviar para revisión"}</button>
    </form> : <p>Se alcanzó el límite de archivos para este envío.</p>)}
    {canReview && status === "cargado" && <div className="dossier-evidence-actions"><button className="outline-button small" type="button" disabled={pending} onClick={() => decide("en_revision")}>Iniciar revisión</button></div>}
    {canReview && status === "en_revision" && (showCorrectionForm ? <form className="dossier-evidence-form" onSubmit={(event) => {
      event.preventDefault();
      decide("correcciones", String(new FormData(event.currentTarget).get("note") ?? ""));
    }}>
      <label htmlFor={`${formId}-note`}>Comentario para la empresa (opcional)</label>
      <textarea id={`${formId}-note`} name="note" rows={3} maxLength={1000} disabled={pending} />
      <div className="dossier-evidence-actions">
        <button className="primary-button small" type="submit" disabled={pending}>Solicitar correcciones</button>
        <button className="outline-button small" type="button" disabled={pending} onClick={() => setShowCorrectionForm(false)}>Cancelar</button>
      </div>
    </form> : <div className="dossier-evidence-actions">
      <button className="primary-button small" type="button" disabled={pending} onClick={() => decide("aprobado")}>Aprobar requisito</button>
      <button className="outline-button small" type="button" disabled={pending} onClick={() => setShowCorrectionForm(true)}>No aprobar</button>
    </div>)}
    {error && <p className="form-error" role="alert">{error}</p>}
    {notice && <p className="registration-notice" role="status">{notice}</p>}
    <DossierComments accountId={accountId} organizationId={organizationId} dossierId={dossierId} requirementId={requirement.id} />
  </section>;
}
