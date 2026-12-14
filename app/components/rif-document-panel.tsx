import { useEffect, useState } from "react";

import { uploadRifDocument, type RifDocumentSummary } from "@/lib/rif-document";

type Props = {
  organizationId: string;
  hasRif: boolean | null;
  document: RifDocumentSummary | null;
  canUpload: boolean;
  uploadOnly?: boolean;
  alreadyUploaded?: boolean;
  onUpdated: () => void;
};

export default function RifDocumentPanel({ organizationId, hasRif, document, canUpload, uploadOnly = false, alreadyUploaded = false, onUpdated }: Props) {
  const [currentDocument, setCurrentDocument] = useState(document);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => setCurrentDocument(document), [document]);

  const handleUpload = async () => {
    if (!file || isUploading) return;
    setError("");
    setNotice("");
    setIsUploading(true);
    try {
      const savedDocument = await uploadRifDocument(organizationId, file);
      setCurrentDocument(savedDocument);
      setFile(null);
      setNotice("PDF del RIF cargado. Por seguridad, no podrá reemplazarse.");
      onUpdated();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "No se pudo cargar el PDF del RIF.");
    } finally {
      setIsUploading(false);
    }
  };

  return <section className="panel rif-document-panel">
    <div className="panel-heading"><div><div className="eyebrow">DOCUMENTACIÓN PRIVADA</div><h2>PDF del RIF</h2><p>{hasRif ? "Obligatorio para organizaciones con RIF registrado. Puedes adjuntarlo después del registro de la empresa." : "Documento requerido cuando la organización cuenta con RIF."}</p></div>{hasRif && !alreadyUploaded && !currentDocument && <span className="status-tag">Obligatorio · Pendiente</span>}</div>
    {uploadOnly && (alreadyUploaded || currentDocument) ? <p className="bita-dashboard-empty">El PDF del RIF ya está cargado en el expediente.</p> : currentDocument ? <div className="rif-document-saved"><strong>Documento del RIF resguardado</strong><a className="bita-report-link" href={`/api/organizations/${encodeURIComponent(organizationId)}/rif-document`} target="_blank" rel="noreferrer">Abrir PDF privado · {currentDocument.fileName}</a><small>Cargado el {new Date(currentDocument.uploadedAt).toLocaleDateString("es")}. No se permiten reemplazos.</small></div> : hasRif === false ? <p className="bita-dashboard-empty">La organización indicó que no cuenta con RIF.</p> : hasRif !== true ? <p className="bita-dashboard-empty">{uploadOnly ? "La persona titular o Administración debe confirmar primero si la organización cuenta con RIF." : "Confirma primero en Perfil institucional si la organización cuenta con RIF."}</p> : !canUpload ? <p className="bita-dashboard-empty">El PDF del RIF está pendiente. Solo una persona autorizada para este expediente puede cargarlo.</p> : <div className="bita-report-upload"><p>Adjunta el documento PDF correspondiente al RIF registrado. La carga es única y no permite sustituciones.</p><label htmlFor={`rif-document-file-${organizationId}`}>Documento del RIF <span>(PDF, máximo 8 MB)</span><input id={`rif-document-file-${organizationId}`} type="file" accept="application/pdf,.pdf" disabled={isUploading} onChange={(event) => { const selectedFile = event.target.files?.[0] ?? null; setError(""); if (selectedFile && selectedFile.size > 8 * 1024 * 1024) { setFile(null); setError("El PDF del RIF no puede superar 8 MB."); return; } setFile(selectedFile); }} /></label><button className="primary-button small" type="button" disabled={!file || isUploading} onClick={handleUpload}>{isUploading ? "Cargando…" : "Cargar PDF del RIF"}</button></div>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {notice && <p className="bita-report-notice" role="status">{notice}</p>}
  </section>;
}
