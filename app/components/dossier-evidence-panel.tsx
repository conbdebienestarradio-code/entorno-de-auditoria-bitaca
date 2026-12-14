import { useState, type FormEvent } from "react";

export default function DossierEvidencePanel({ organizationId, dossierId, requirement, files, canUpload, onUpdated }: {
  organizationId: string;
  dossierId: string;
  requirement: { id: string; code: string; acceptedFormats: string; maxFileSizeMb: number; maxFiles: number };
  files: { id: string; fileName: string }[];
  canUpload: boolean;
  onUpdated: () => Promise<unknown>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [uploaded, setUploaded] = useState(false);
  const maxMb = Math.min(4, requirement.maxFileSizeMb);
  const query = new URLSearchParams({ organizationId, dossierId, requirementId: requirement.id });
  const path = `/api/dossier-evidence?${query}`;

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("evidence");
    setError("");
    setUploaded(false);
    if (!(file instanceof File) || !file.size || file.size > maxMb * 1024 * 1024) {
      setError(`Selecciona un archivo de hasta ${maxMb} MB.`);
      return;
    }
    setPending(true);
    try {
      const response = await fetch(path, { method: "POST", headers: { "X-Evidence-Name": encodeURIComponent(file.name) }, body: file });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.statusMessage ?? (response.status === 413 ? `El archivo supera ${maxMb} MB.` : "No se pudo cargar la evidencia."));
      }
      form.reset();
      setUploaded(true);
      await onUpdated();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo cargar la evidencia.");
    } finally {
      setPending(false);
    }
  }

  return <section className="evidence-slot dossier-evidence" aria-label={`Evidencias de ${requirement.code}`}>
    {files.length ? <ul className="dossier-access-list">{files.map((file) => <li key={file.id}><a href={`${path}&id=${encodeURIComponent(file.id)}`}>{file.fileName}</a><small>Enviada para revisión</small></li>)}</ul> : <p>Todavía no hay evidencias cargadas.</p>}
    {canUpload && (files.length < requirement.maxFiles ? <form className="dossier-evidence-form" onSubmit={upload}>
      <label htmlFor={`evidence-${requirement.id}`}>Adjuntar evidencia</label>
      <input id={`evidence-${requirement.id}`} name="evidence" type="file" accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png" required disabled={pending} />
      <small>{requirement.acceptedFormats} · Hasta {maxMb} MB por archivo</small>
      <button className="primary-button small" type="submit" disabled={pending}>{pending ? "Cargando…" : "Enviar para revisión"}</button>
    </form> : <p>Se alcanzó el límite de archivos para este requisito.</p>)}
    {error && <p className="form-error" role="alert">{error}</p>}
    {uploaded && <p className="registration-notice" role="status">Evidencia enviada para revisión.</p>}
  </section>;
}
