import { actionErrorMessage, useActionMutation } from "@agent-native/core/client/hooks";
import { IconFileSpreadsheet, IconUpload } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import type { Sheet } from "read-excel-file/browser";

import { analyzeBitaSheets, bitaRegistrationCodes, getBitaEntityType, getBitaOrganizationMismatch, type BitaEntityType } from "@/lib/bita-requirements";

type Props = {
  dossierId: string;
  organization: { id: string; name: string; entityType: string | null };
  requirements: { code: string; title: string; requestedEvidence: string; required: boolean; bitaReference: string | null }[];
  legacyRequestedCount: number;
  onRequirementsChanged: (organizationId: string) => Promise<void>;
  onOpenDossier: () => void;
};

type AnalysisOutcome =
  | { status: "accepted"; preview: ReturnType<typeof analyzeBitaSheets> }
  | { status: "rejected"; reason: string };

const entityTypeLabel: Record<BitaEntityType, string> = { empresa: "Empresa", emprendimiento: "Emprendimiento" };

export default function BitaRequirementsPanel({ dossierId, organization, requirements, legacyRequestedCount, onRequirementsChanged, onOpenDossier }: Props) {
  const apply = useActionMutation("apply-bita-requirements", {
    skipActionQueryInvalidation: true,
    onSuccess: (_, { organizationId }) => onRequirementsChanged(organizationId),
  });
  const deactivate = useActionMutation("deactivate-legacy-dossier-requirements", {
    skipActionQueryInvalidation: true,
    onSuccess: (_, { organizationId }) => onRequirementsChanged(organizationId),
  });
  const [confirmingLegacy, setConfirmingLegacy] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [outcome, setOutcome] = useState<AnalysisOutcome | null>(null);
  const [omitted, setOmitted] = useState<string[]>([]);
  const [appliedCodes, setAppliedCodes] = useState<string[]>([]);
  const [confirmedType, setConfirmedType] = useState<BitaEntityType | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const preview = outcome?.status === "accepted" ? outcome.preview : null;
  const rejection = outcome?.status === "rejected" ? outcome.reason : null;
  const storedType = getBitaEntityType(organization.entityType);
  const entityType = storedType ?? confirmedType;
  const registrationCode = entityType ? bitaRegistrationCodes[entityType] : null;
  const suggestions = preview ? [...preview.suggestions] : [];
  if (preview && registrationCode) {
    suggestions.unshift({ code: registrationCode, basis: [{ reason: `Documento de registro requerido para ${entityType === "empresa" ? "empresas" : "emprendimientos"}.`, sources: [] }] });
  }
  const items = suggestions.map((item) => {
    const requirement = requirements.find(({ code }) => item.code === code);
    return { ...item, requirement, requested: !!requirement && (requirement.required || appliedCodes.includes(item.code)) };
  });
  const available = items.filter(({ requirement, requested }) => requirement && !requested);
  const selected = available.filter(({ code }) => !omitted.includes(code)).map(({ code }) => code);
  const busy = reading || apply.isPending || deactivate.isPending;
  const canApply = selected.length > 0 && !busy;
  const selectionHint = available.length
    ? selected.length ? `${selected.length === 1 ? "1 requisito seleccionado" : `${selected.length} requisitos seleccionados`}. Agregarlos no envía ningún correo.` : "Marca al menos un requisito para agregarlo al expediente."
    : items.some(({ requested }) => requested) ? "No hay requisitos nuevos para agregar. Los documentos disponibles de esta propuesta ya están solicitados."
      : "No se encontraron requisitos activos para agregar.";

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const doc = panel.ownerDocument;

    const handleOutsideFileDrop = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes("Files") || event.composedPath().includes(panel)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = busy ? "none" : "copy";
      if (event.type === "drop" && !busy) {
        setDragging(false);
        setError("Suelta el Excel en la tarjeta «Sugerir requisitos desde Bítaca» o usa Seleccionar Excel.");
      }
    };

    doc.addEventListener("dragover", handleOutsideFileDrop);
    doc.addEventListener("drop", handleOutsideFileDrop);
    return () => {
      doc.removeEventListener("dragover", handleOutsideFileDrop);
      doc.removeEventListener("drop", handleOutsideFileDrop);
    };
  }, [busy]);

  function selectFiles(files: FileList | null) {
    if (busy || !files?.length) return;
    const file = files[0];
    setSelectedFile(null);
    setOutcome(null);
    setOmitted([]);
    setAppliedCodes([]);
    setConfirmedType(null);
    setError("");
    setNotice("");
    if (files.length > 1) {
      setError("Carga un solo archivo Excel a la vez.");
      return;
    }
    if (!/\.xlsx$/i.test(file.name) || file.size > 5 * 1024 * 1024) {
      setError("Selecciona un archivo .xlsx de hasta 5 MB exportado por Bítaca.");
      return;
    }
    setSelectedFile(file);
    return file;
  }

  async function analyzeFile(file: File) {
    if (busy) return;
    setError("");
    setReading(true);
    try {
      let sheets: Sheet[];
      try {
        const { default: readXlsx } = await import("read-excel-file/browser");
        // El Preview puede bloquear los workers creados desde URLs blob.
        sheets = await readXlsx(file, { worker: false });
      } catch {
        throw new Error("No se pudo leer el Excel. Descarga nuevamente el archivo de respuestas de Bítaca e inténtalo otra vez.");
      }
      const analysis = analyzeBitaSheets(sheets.map(({ data }) => data), requirements);
      const mismatch = getBitaOrganizationMismatch(analysis.organizationName, organization.name);
      if (!mismatch) setConfirmedType(analysis.entityType);
      setOutcome(mismatch ? { status: "rejected", reason: mismatch } : { status: "accepted", preview: analysis });
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo leer el Excel.");
    } finally {
      setReading(false);
    }
  }

  async function deactivateLegacy() {
    if (busy || !confirmingLegacy) return;
    setError("");
    setNotice("");
    try {
      const result = await deactivate.mutateAsync({ organizationId: organization.id, dossierId, confirmed: true });
      setConfirmingLegacy(false);
      setNotice(result.deactivatedCount === 0 ? "Ya no quedaban solicitudes heredadas activas."
        : result.deactivatedCount === 1 ? "Se desactivó 1 solicitud heredada."
          : `Se desactivaron ${result.deactivatedCount} solicitudes heredadas.`);
    } catch (error) {
      setError(actionErrorMessage(error) ?? "No se pudieron desactivar las solicitudes heredadas.");
    }
  }

  async function applySelection() {
    if (!preview || !canApply) return;
    setError("");
    setNotice("");
    try {
      const result = await apply.mutateAsync({ organizationId: organization.id, dossierId, codes: selected, entityType: entityType ?? undefined });
      setAppliedCodes((current) => [...new Set([...current, ...result.codes])]);
      setNotice(result.addedCount === 0 ? "Los requisitos seleccionados ya estaban solicitados."
        : result.addedCount === 1 ? "Se agregó 1 requisito al expediente."
          : `Se agregaron ${result.addedCount} requisitos al expediente.`);
    } catch (error) {
      setError(actionErrorMessage(error) ?? "No se pudieron solicitar los requisitos. Actualiza el expediente si el problema continúa.");
    }
  }

  return (
    <section
      ref={panelRef}
      className={`panel bita-requirements-panel${dragging && !busy ? " is-dragging" : ""}`}
      aria-labelledby="bita-requirements-heading"
      aria-busy={busy}
      onDragOver={(event) => {
        event.preventDefault();
        const canDrop = !busy && event.dataTransfer.types.includes("Files");
        event.dataTransfer.dropEffect = canDrop ? "copy" : "none";
        setDragging(canDrop);
      }}
      onDragLeave={(event) => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (busy) return;
        if (!event.dataTransfer.files.length) {
          setError("Arrastra el archivo .xlsx desde tu equipo o selecciónalo con el botón.");
          return;
        }
        const file = selectFiles(event.dataTransfer.files);
        if (file) void analyzeFile(file);
      }}
    >
      <div className="bita-requirements-header">
        <span className="bita-requirements-icon"><IconFileSpreadsheet size={23} stroke={1.7} aria-hidden="true" /></span>
        <div>
          <h2 id="bita-requirements-heading">Sugerir requisitos desde Bítaca</h2>
          <p>Analiza el Excel de la evaluación de impacto para revisar qué evidencias solicitar a <strong>{organization.name}</strong>.</p>
        </div>
      </div>
      {legacyRequestedCount > 0 && <div className="bita-requirements-source">
        <strong>Solicitudes heredadas: {legacyRequestedCount}</strong>
        <p>{confirmingLegacy ? "Solo se desactivarán las solicitudes marcadas por la migración en este expediente. Las solicitudes manuales se conservarán." : "Estas solicitudes se activaron al migrar el expediente. Puedes desactivarlas antes de aceptar la propuesta del Excel."}</p>
        <div className="bita-legacy-actions">
          <button className="outline-button small" type="button" disabled={busy} onClick={() => {
            if (confirmingLegacy) void deactivateLegacy();
            else setConfirmingLegacy(true);
          }}>{deactivate.isPending ? "Desactivando…" : confirmingLegacy ? "Confirmar desactivación" : "Desactivar solicitudes heredadas"}</button>
          {confirmingLegacy && <button className="outline-button small" type="button" disabled={busy} onClick={() => setConfirmingLegacy(false)}>Cancelar</button>}
        </div>
      </div>}
      <div className="bita-requirements-upload">
        <label className="outline-button bita-requirements-file">
          <IconUpload size={16} aria-hidden="true" /> {selectedFile ? "Cambiar Excel" : "Seleccionar Excel"}
          <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" aria-label="Excel de respuestas de Bítaca" disabled={busy} onChange={(event) => {
            selectFiles(event.currentTarget.files);
            event.currentTarget.value = "";
          }} />
        </label>
        <div className="bita-requirements-dropzone" role="group" aria-label="Zona para soltar el Excel" aria-disabled={busy}>
          <IconFileSpreadsheet size={19} stroke={1.7} aria-hidden="true" />
          <span><strong>{dragging && !busy ? "Suelta el Excel aquí" : "O arrastra el Excel aquí"}</strong><small>.xlsx · hasta 5 MB · análisis al soltar</small></span>
        </div>
      </div>
      <div className="bita-requirements-analysis">
        <div role="status">
          {selectedFile && <strong>{selectedFile.name}</strong>}
          <p>{reading ? "Analizando las respuestas…"
            : rejection ? "Análisis completado: Excel rechazado."
            : preview ? (items.length ? `Análisis completado: ${items.length === 1 ? "1 requisito" : `${items.length} requisitos`} en la propuesta.` : "Análisis completado. No se encontraron requisitos relacionados.")
            : selectedFile ? (error ? "Revisa el aviso para continuar." : "Archivo listo para analizar.")
            : "Selecciona o arrastra el archivo de respuestas de Bítaca."}</p>
        </div>
        <button type="button" className="primary-button small" disabled={!selectedFile || busy || !!outcome} onClick={() => { if (selectedFile) void analyzeFile(selectedFile); }}>
          {reading ? "Analizando…" : "Analizar Excel"}
        </button>
      </div>
      {rejection && <p className="form-error" role="alert">{rejection}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {preview && <div className="bita-requirements-review">
        <div className="bita-requirements-source">
          <strong>Revisar propuesta</strong>
          <p>Organización en el Excel: {preview.organizationName.slice(0, 200)}{preview.entityType ? ` · ${entityTypeLabel[preview.entityType]}` : ""}.</p>
        </div>
        {!storedType && <label className="bita-requirements-type">
          Tipo de organización para el documento de registro
          <select value={confirmedType ?? ""} onChange={(event) => setConfirmedType(getBitaEntityType(event.target.value))} disabled={apply.isPending}>
            <option value="">Sin tipo de registro</option>
            <option value="empresa">Empresa</option>
            <option value="emprendimiento">Emprendimiento</option>
          </select>
        </label>}
        {items.length > 0 && <ul className="bita-requirements-list">
          {items.map(({ code, basis, requirement, requested }) => <li key={code}>
            <label>
              <input type="checkbox" checked={!!requirement && (code === registrationCode || requested || !omitted.includes(code))} disabled={!requirement || code === registrationCode || requested || apply.isPending} onChange={(event) => {
                const checked = event.target.checked;
                setOmitted((current) => checked ? current.filter((item) => item !== code) : [...current, code]);
              }} />
              <span><strong>{code}{requirement && ` · ${requirement.title}`}</strong><small>{basis[0].reason}</small></span>
            </label>
            {(!requirement || requested || code === registrationCode) && <span className="status-tag">{!requirement ? "No disponible" : requested ? "Ya solicitado" : "Obligatorio por tipo"}</span>}
            {basis.some(({ sources }) => sources.length > 0) && <details className="bita-requirement-basis">
              <summary aria-label={`Ver respuestas vinculadas a ${code}`}>Ver respuestas vinculadas</summary>
              <ul>{basis.map(({ reason, sources }) => <li key={sources.map(({ field }) => field).join("|")}>
                <p>{reason}</p>
                <dl>{sources.map(({ field, question, answer }) => <div key={field}>
                  <dt>{question || field}</dt>
                  <dd>{answer}</dd>
                </div>)}</dl>
              </li>)}</ul>
            </details>}
          </li>)}
        </ul>}
        {!entityType && <p>Selecciona el tipo de organización si también quieres solicitar su documento de registro.</p>}
        <div className="bita-requirements-footer">
          <p role="status">{selectionHint}</p>
          <button type="button" className="primary-button small" disabled={!canApply} onClick={() => void applySelection()}>
            {apply.isPending ? "Agregando…" : "Agregar seleccionados al expediente"}
          </button>
          {appliedCodes.length > 0 && <button type="button" className="outline-button small" disabled={busy} onClick={onOpenDossier}>Ver expediente</button>}
        </div>
      </div>}
      {notice && <p className="bita-report-notice" role="status">{notice}</p>}
    </section>
  );
}
