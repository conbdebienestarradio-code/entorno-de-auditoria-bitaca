import { actionErrorMessage, useActionMutation } from "@agent-native/core/client/hooks";
import { IconFileSpreadsheet, IconUpload } from "@tabler/icons-react";
import { useState } from "react";
import type { Sheet } from "read-excel-file/browser";

import { analyzeBitaSheets, bitaRegistrationCodes, getBitaEntityType, normalizeBitaText, type BitaEntityType, type BitaRequirementCode } from "@/lib/bita-requirements";

type Props = {
  dossierId: string;
  organization: { name: string; entityType: string | null };
  requirements: { code: string; title: string; required: boolean }[];
};

const entityTypeLabel: Record<BitaEntityType, string> = { empresa: "Empresa", emprendimiento: "Emprendimiento" };

export default function BitaRequirementsPanel({ dossierId, organization, requirements }: Props) {
  const apply = useActionMutation("apply-bita-requirements");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState<ReturnType<typeof analyzeBitaSheets> | null>(null);
  const [omitted, setOmitted] = useState<BitaRequirementCode[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [confirmedType, setConfirmedType] = useState<BitaEntityType | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const storedType = getBitaEntityType(organization.entityType);
  const entityType = storedType ?? confirmedType;
  const registrationCode = entityType ? bitaRegistrationCodes[entityType] : null;
  const nameMatches = !!preview?.organizationName && normalizeBitaText(organization.name) === normalizeBitaText(preview.organizationName);
  const typeMismatch = !!storedType && !!preview?.entityType && storedType !== preview.entityType;
  const needsConfirmation = !nameMatches || typeMismatch;
  const suggestions = preview ? [...preview.suggestions] : [];
  if (preview && registrationCode) {
    suggestions.unshift({ code: registrationCode, reason: `Documento de registro requerido para ${entityType === "empresa" ? "empresas" : "emprendimientos"}.` });
  }
  const items = suggestions.map((item) => ({ ...item, requirement: requirements.find(({ code }) => item.code === code) }));
  const selected = items.filter(({ code, requirement }) => requirement && !requirement.required && !omitted.includes(code)).map(({ code }) => code);
  const hasRegistrationRequirement = requirements.some(({ code }) => code === registrationCode);
  const canApply = hasRegistrationRequirement && selected.length > 0 && (!needsConfirmation || confirmed) && !apply.isPending;

  const busy = reading || apply.isPending;

  function selectFiles(files: FileList | null) {
    if (busy || !files?.length) return;
    const file = files[0];
    setSelectedFile(null);
    setPreview(null);
    setOmitted([]);
    setConfirmed(false);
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
      setPreview(analyzeBitaSheets(sheets.map(({ data }) => data)));
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo leer el Excel.");
    } finally {
      setReading(false);
    }
  }

  async function applySelection() {
    if (!preview || !entityType || !canApply) return;
    setError("");
    setNotice("");
    try {
      const result = await apply.mutateAsync({ dossierId, codes: selected, entityType });
      setOmitted((current) => [...new Set([...current, ...result.codes])]);
      setNotice(result.addedCount === 0 ? "Los requisitos seleccionados ya estaban solicitados."
        : result.addedCount === 1 ? "Se agregó 1 requisito al expediente."
          : `Se agregaron ${result.addedCount} requisitos al expediente.`);
    } catch (error) {
      setError(actionErrorMessage(error) ?? "No se pudieron solicitar los requisitos. Actualiza el expediente si el problema continúa.");
    }
  }

  return (
    <section className="panel bita-requirements-panel" aria-labelledby="bita-requirements-heading" aria-busy={busy}>
      <div className="bita-requirements-header">
        <span className="bita-requirements-icon"><IconFileSpreadsheet size={23} stroke={1.7} aria-hidden="true" /></span>
        <div>
          <h2 id="bita-requirements-heading">Sugerir requisitos desde Bítaca</h2>
          <p>Analiza el Excel de la evaluación de impacto para revisar qué evidencias solicitar a <strong>{organization.name}</strong>.</p>
        </div>
      </div>
      <div className="bita-requirements-upload">
        <label className="outline-button bita-requirements-file">
          <IconUpload size={16} aria-hidden="true" /> {selectedFile ? "Cambiar Excel" : "Seleccionar Excel"}
          <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" aria-label="Excel de respuestas de Bítaca" disabled={busy} onChange={(event) => {
            selectFiles(event.currentTarget.files);
            event.currentTarget.value = "";
          }} />
        </label>
        <div
          className={`bita-requirements-dropzone${dragging && !busy ? " is-dragging" : ""}`}
          role="group"
          aria-label="Zona para soltar el Excel"
          aria-disabled={busy}
          onDragOver={(event) => {
            event.preventDefault();
            const canDrop = !busy && event.dataTransfer.types.includes("Files");
            event.dataTransfer.dropEffect = canDrop ? "copy" : "none";
            setDragging(canDrop);
          }}
          onDragLeave={() => setDragging(false)}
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
          <IconFileSpreadsheet size={19} stroke={1.7} aria-hidden="true" />
          <span><strong>{dragging && !busy ? "Suelta el Excel aquí" : "O arrastra el Excel aquí"}</strong><small>.xlsx · hasta 5 MB · análisis al soltar</small></span>
        </div>
      </div>
      <div className="bita-requirements-analysis">
        <div role="status">
          {selectedFile && <strong>{selectedFile.name}</strong>}
          <p>{reading ? "Analizando las respuestas…" : preview ? "Análisis completado. Revisa la propuesta más abajo." : selectedFile ? (error ? "No se pudo completar el análisis." : "Archivo listo para analizar.") : "Selecciona o arrastra el archivo de respuestas de Bítaca."}</p>
        </div>
        <button type="button" className="primary-button small" disabled={!selectedFile || busy || !!preview} onClick={() => { if (selectedFile) void analyzeFile(selectedFile); }}>
          {reading ? "Analizando…" : "Analizar Excel"}
        </button>
      </div>
      {preview && <div className="bita-requirements-review">
        <div className="bita-requirements-source">
          <strong>Revisar propuesta</strong>
          <p>Organización en el Excel: {preview.organizationName || "sin nombre identificado"}{preview.entityType ? ` · ${entityTypeLabel[preview.entityType]}` : ""}.</p>
        </div>
        {needsConfirmation && <label className="bita-requirements-confirm">
          <input type="checkbox" checked={confirmed} disabled={apply.isPending} onChange={(event) => setConfirmed(event.target.checked)} />
          <span>
            {!nameMatches && "No se pudo verificar que el nombre del Excel coincida con el del expediente. "}
            {typeMismatch && `El tipo del Excel es distinto; se usará el tipo del expediente (${entityTypeLabel[storedType]}). `}
            Confirmo que este Excel corresponde al expediente de {organization.name}.
          </span>
        </label>}
        {!storedType && <label className="bita-requirements-type">
          Tipo de organización para el documento de registro
          <select value={confirmedType ?? ""} onChange={(event) => setConfirmedType(getBitaEntityType(event.target.value))} disabled={apply.isPending}>
            <option value="">Pendiente de confirmar</option>
            <option value="empresa">Empresa</option>
            <option value="emprendimiento">Emprendimiento</option>
          </select>
        </label>}
        {items.length ? <ul className="bita-requirements-list">
          {items.map(({ code, reason, requirement }) => <li key={code}>
            <label>
              <input type="checkbox" checked={!!requirement && (code === registrationCode || requirement.required || !omitted.includes(code))} disabled={!requirement || code === registrationCode || requirement.required || apply.isPending} onChange={(event) => {
                const checked = event.target.checked;
                setOmitted((current) => checked ? current.filter((item) => item !== code) : [...current, code]);
              }} />
              <span><strong>{code}{requirement && ` · ${requirement.title}`}</strong><small>{reason}</small></span>
            </label>
            {(!requirement || requirement.required || code === registrationCode) && <span className="status-tag">{!requirement ? "No disponible" : requirement.required ? "Ya solicitado" : "Obligatorio por tipo"}</span>}
          </li>)}
        </ul> : <p>El Excel no generó sugerencias con las reglas del piloto.</p>}
        <div className="bita-requirements-footer">
          <p>{!entityType ? "Confirma el tipo de organización para continuar." : !hasRegistrationRequirement ? "El documento de registro obligatorio no está activo en el catálogo." : "Solo se agregan los requisitos marcados. El Excel se lee en este navegador y no se guarda."}</p>
          <button type="button" className="primary-button small" disabled={!canApply} onClick={() => void applySelection()}>
            {apply.isPending ? "Agregando…" : selected.length > 0 ? `Agregar ${selected.length} al expediente` : "Agregar al expediente"}
          </button>
        </div>
      </div>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="bita-report-notice" role="status">{notice}</p>}
    </section>
  );
}
