import { useActionMutation, useActionQuery } from "@agent-native/core/client/hooks";
import { useEffect, useState, type FormEvent } from "react";
import { IconArrowRight, IconBook2, IconChevronDown, IconCreditCard, IconFileText, IconLock } from "@tabler/icons-react";
import { uploadCertificationManual } from "@/lib/certification-manual";

type TariffRange = { id: string; minimumRevenue: number; maximumRevenue: number | null; applicationFee: number; annualCertificationFee: number };
type TariffRangeDraft = { minimumRevenue: string; maximumRevenue: string; applicationFee: string; annualCertificationFee: string };
type CertificationManualSummary = { draftFileName: string | null; draftUploadedAt: string | null; publishedFileName: string | null; publishedAt: string | null };
const emptyRangeDraft: TariffRangeDraft = { minimumRevenue: "", maximumRevenue: "", applicationFee: "", annualCertificationFee: "" };
const areas = ["Gobernanza", "Trabajadores", "Clientes", "Comunidad", "Medio Ambiente"] as const;

export default function PortalAdminWorkspace() {
  const { data, isLoading, error } = useActionQuery("get-administration-data", {});
  const createRequirement = useActionMutation("create-catalog-requirement");
  const setRequirementActive = useActionMutation("set-catalog-requirement-active");
  const [catalogError, setCatalogError] = useState("");
  const [code, setCode] = useState("");
  const [area, setArea] = useState<(typeof areas)[number]>("Gobernanza");
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [evidence, setEvidence] = useState("");
  const saveTariffs = useActionMutation("save-certification-tariffs");
  const publishTariffs = useActionMutation("publish-certification-tariffs");
  const publishManual = useActionMutation("publish-certification-manual");
  const [currency, setCurrency] = useState("");
  const [ranges, setRanges] = useState<TariffRange[]>([]);
  const [rangeDraft, setRangeDraft] = useState<TariffRangeDraft>(emptyRangeDraft);
  const [tariffError, setTariffError] = useState("");
  const [tariffNotice, setTariffNotice] = useState("");
  const [activeSection, setActiveSection] = useState<"requirements" | "costs" | "manual">("requirements");
  const [catalogExpanded, setCatalogExpanded] = useState(false);
  const [manualFile, setManualFile] = useState<File | null>(null);
  const [manual, setManual] = useState<CertificationManualSummary | null>(null);
  const [manualError, setManualError] = useState("");
  const [manualNotice, setManualNotice] = useState("");
  const [manualUploading, setManualUploading] = useState(false);

  useEffect(() => {
    setManual(data?.manual ?? null);
  }, [data?.manual]);

  useEffect(() => {
    if (!data?.tariffs) return;
    setCurrency(data.tariffs.draftCurrency);
    setRanges(data.tariffs.draftRanges);
  }, [data?.tariffs]);

  const savedCurrency = data?.tariffs?.draftCurrency ?? "";
  const savedRanges = data?.tariffs?.draftRanges ?? [];
  const hasUnsavedChanges = currency !== savedCurrency || JSON.stringify(ranges) !== JSON.stringify(savedRanges);
  const formatAmount = (amount: number, currentCurrency: string) => new Intl.NumberFormat("es", { style: "currency", currency: currentCurrency }).format(amount);

  const addRange = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const minimumRevenue = Number(rangeDraft.minimumRevenue);
    const maximumRevenue = rangeDraft.maximumRevenue === "" ? null : Number(rangeDraft.maximumRevenue);
    if (maximumRevenue !== null && maximumRevenue <= minimumRevenue) {
      setTariffError("El límite superior debe ser mayor que el inferior.");
      return;
    }
    const overlaps = ranges.some((range) => minimumRevenue <= (range.maximumRevenue ?? Infinity) && (maximumRevenue ?? Infinity) >= range.minimumRevenue);
    if (overlaps) {
      setTariffError("Este rango se cruza con otro tramo configurado.");
      return;
    }
    setRanges((current) => [...current, {
      id: crypto.randomUUID(),
      minimumRevenue,
      maximumRevenue,
      applicationFee: Number(rangeDraft.applicationFee),
      annualCertificationFee: Number(rangeDraft.annualCertificationFee),
    }].sort((left, right) => left.minimumRevenue - right.minimumRevenue));
    setRangeDraft(emptyRangeDraft);
    setTariffError("");
    setTariffNotice("");
  };

  const addRequirement = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCatalogError("");
    try {
      await createRequirement.mutateAsync({ code: code.trim().toUpperCase(), area, title, instructions, requestedEvidence: evidence });
      setCode("");
      setTitle("");
      setInstructions("");
      setEvidence("");
      setCatalogExpanded(true);
    } catch {
      setCatalogError("No se pudo agregar el requisito. Verifica que el código no exista.");
    }
  };

  const toggleRequirement = async (requirementId: string, active: boolean) => {
    setCatalogError("");
    try {
      await setRequirementActive.mutateAsync({ requirementId, active });
    } catch {
      setCatalogError("No se pudo cambiar el estado del requisito.");
    }
  };

  const saveDraft = async () => {
    setTariffError("");
    setTariffNotice("");
    try {
      await saveTariffs.mutateAsync({ currency, ranges });
      setTariffNotice("Borrador guardado. Los costos públicos no cambian hasta que los publiques.");
    } catch {
      setTariffError("No se pudo guardar el borrador. Verifica que los tramos no se superpongan.");
    }
  };

  const publishDraft = async () => {
    setTariffError("");
    setTariffNotice("");
    try {
      await publishTariffs.mutateAsync({});
      setTariffNotice("Los costos se publicaron en la página pública.");
    } catch {
      setTariffError("Guarda un borrador válido con al menos un tramo antes de publicar.");
    }
  };

  const saveManualDraft = async () => {
    if (!manualFile) return;
    setManualError("");
    setManualNotice("");
    setManualUploading(true);
    try {
      const draft = await uploadCertificationManual(manualFile);
      setManual((current) => ({
        draftFileName: draft.draftFileName,
        draftUploadedAt: draft.draftUploadedAt,
        publishedFileName: current?.publishedFileName ?? null,
        publishedAt: current?.publishedAt ?? null,
      }));
      setManualFile(null);
      setManualNotice("Borrador del manual guardado. Aún no es visible públicamente.");
    } catch (uploadError) {
      setManualError(uploadError instanceof Error ? uploadError.message : "No se pudo guardar el borrador del manual.");
    } finally {
      setManualUploading(false);
    }
  };

  const publishManualDraft = async () => {
    setManualError("");
    setManualNotice("");
    try {
      const result = await publishManual.mutateAsync({});
      setManual((current) => ({
        draftFileName: current?.draftFileName ?? result.fileName,
        draftUploadedAt: current?.draftUploadedAt ?? null,
        publishedFileName: result.fileName,
        publishedAt: result.publishedAt,
      }));
      setManualNotice("El manual se publicó en la página pública.");
    } catch {
      setManualError("No se pudo publicar el manual. Guarda primero un borrador válido.");
    }
  };

  const publishedCurrency = data?.tariffs?.publishedCurrency;
  const publishedRanges = data?.tariffs?.publishedRanges ?? [];

  return <div className="portal-admin-workspace">
    <nav className="admin-submenu" aria-label="Secciones de administración" role="tablist">
      <button id="admin-requirements-tab" type="button" role="tab" aria-selected={activeSection === "requirements"} aria-controls="admin-requirements-panel" className={activeSection === "requirements" ? "is-active" : ""} onClick={() => setActiveSection("requirements")}><IconFileText size={18} /><span>Gestionar requisitos</span></button>
      <button id="admin-costs-tab" type="button" role="tab" aria-selected={activeSection === "costs"} aria-controls="admin-costs-panel" className={activeSection === "costs" ? "is-active" : ""} onClick={() => setActiveSection("costs")}><IconCreditCard size={18} /><span>Gestionar costos</span></button>
      <button id="admin-manual-tab" type="button" role="tab" aria-selected={activeSection === "manual"} aria-controls="admin-manual-panel" className={activeSection === "manual" ? "is-active" : ""} onClick={() => setActiveSection("manual")}><IconBook2 size={18} /><span>Manual de Uso de Sello de certificación</span></button>
    </nav>
    <section id="admin-requirements-panel" className="panel admin-requirements-panel" role="tabpanel" aria-labelledby="admin-requirements-tab" tabIndex={0} hidden={activeSection !== "requirements"}>
      <div className="panel-heading"><div><div className="eyebrow">CATÁLOGO DE IMPACTO</div><h2>Gestionar requisitos</h2><p>Agrega requisitos y archiva o reactiva entradas sin borrar el historial.</p></div></div>
      <form className="requirement-admin-form" onSubmit={addRequirement}>
        <label htmlFor="admin-requirement-code">Código</label><input id="admin-requirement-code" required maxLength={24} value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="Ej. GOB-13" />
        <label htmlFor="admin-requirement-area">Área</label><select id="admin-requirement-area" value={area} onChange={(event) => setArea(event.target.value as (typeof areas)[number])}>{areas.map((item) => <option key={item}>{item}</option>)}</select>
        <label htmlFor="admin-requirement-title">Nombre del requisito</label><input id="admin-requirement-title" required maxLength={300} value={title} onChange={(event) => setTitle(event.target.value)} />
        <label htmlFor="admin-requirement-evidence">Evidencia solicitada</label><input id="admin-requirement-evidence" required maxLength={1000} value={evidence} onChange={(event) => setEvidence(event.target.value)} />
        <label htmlFor="admin-requirement-instructions">Instrucciones</label><textarea id="admin-requirement-instructions" required maxLength={5000} rows={4} value={instructions} onChange={(event) => setInstructions(event.target.value)} />
        {catalogError && <p className="form-error" role="alert">{catalogError}</p>}
        <button className="primary-button" type="submit" disabled={createRequirement.isPending}>{createRequirement.isPending ? "Guardando…" : "Agregar al catálogo"}<IconArrowRight size={17} /></button>
      </form>
      <button className="admin-catalog-toggle" type="button" aria-expanded={catalogExpanded} aria-controls="admin-catalog-list" onClick={() => setCatalogExpanded((expanded) => !expanded)}><span>Lista del catálogo <small>{data?.requirements.length ?? 0} requisitos</small></span><IconChevronDown size={18} /></button>
      <div id="admin-catalog-list" className="admin-catalog-list" hidden={!catalogExpanded}>
        {data?.requirements.map((requirement) => <article className={`admin-catalog-item ${requirement.active ? "" : "is-archived"}`} key={requirement.id}><div><span>{requirement.area} · {requirement.code}</span><strong>{requirement.title}</strong>{!requirement.active && <small>Archivado</small>}</div><button type="button" className="outline-button small" disabled={setRequirementActive.isPending} onClick={() => toggleRequirement(requirement.id, !requirement.active)}>{requirement.active ? "Archivar" : "Reactivar"}</button></article>)}
        {!isLoading && !data?.requirements.length && <p className="tariff-field-hint">No hay requisitos en el catálogo.</p>}
      </div>
      {error && <p className="form-error" role="alert">No se pudo cargar la configuración de Administración.</p>}
    </section>

    <section id="admin-costs-panel" className="panel tariff-configuration-panel" role="tabpanel" aria-labelledby="admin-costs-tab" tabIndex={0} hidden={activeSection !== "costs"}>
      <div className="panel-heading"><div><div className="eyebrow">COSTOS DE APLICACIÓN Y CERTIFICACIÓN</div><h2>Tramos por ingresos anuales</h2><p>Los cambios se guardan como borrador y requieren publicación explícita.</p></div><IconCreditCard size={22} /></div>
      <label className="tariff-currency-label">Moneda (código ISO 4217)<input disabled={ranges.length > 0} required minLength={3} maxLength={3} pattern="[A-Za-z]{3}" value={currency} onChange={(event) => setCurrency(event.target.value.toUpperCase())} placeholder="USD, EUR…" /></label>
      {ranges.length > 0 && <p className="tariff-field-hint">Para cambiar la moneda, elimina primero los tramos existentes.</p>}
      <form className="tariff-form" onSubmit={addRange}>
        <div className="tariff-field-grid">
          <label>Ingreso anual desde<div className="tariff-amount-input"><span aria-hidden="true">$</span><input type="number" min="0" step="0.01" required value={rangeDraft.minimumRevenue} onChange={(event) => setRangeDraft((current) => ({ ...current, minimumRevenue: event.target.value }))} /></div></label>
          <label>Ingreso anual hasta<div className="tariff-amount-input"><span aria-hidden="true">$</span><input type="number" min={rangeDraft.minimumRevenue || "0"} step="0.01" value={rangeDraft.maximumRevenue} onChange={(event) => setRangeDraft((current) => ({ ...current, maximumRevenue: event.target.value }))} placeholder="Sin límite superior" /></div></label>
          <label>Arancel de aplicación<div className="tariff-amount-input"><span aria-hidden="true">$</span><input type="number" min="0" step="0.01" required value={rangeDraft.applicationFee} onChange={(event) => setRangeDraft((current) => ({ ...current, applicationFee: event.target.value }))} /></div></label>
          <label>Certificación anual<div className="tariff-amount-input"><span aria-hidden="true">$</span><input type="number" min="0" step="0.01" required value={rangeDraft.annualCertificationFee} onChange={(event) => setRangeDraft((current) => ({ ...current, annualCertificationFee: event.target.value }))} /></div></label>
        </div>
        {tariffError && <p className="file-error" role="alert">{tariffError}</p>}
        <button type="submit" className="primary-button small" disabled={!currency}>Agregar tramo</button>
      </form>
      <ul className="tariff-range-list">{ranges.map((range) => <li className="tariff-range-card" key={range.id}><div><strong>{formatAmount(range.minimumRevenue, currency)} — {range.maximumRevenue === null ? "Sin límite superior" : formatAmount(range.maximumRevenue, currency)}</strong><span>Aplicación: {formatAmount(range.applicationFee, currency)}</span><span>Certificación anual: {formatAmount(range.annualCertificationFee, currency)}</span></div><button type="button" className="file-remove-button" aria-label="Eliminar tramo" onClick={() => { setRanges((current) => current.filter((item) => item.id !== range.id)); setTariffNotice(""); }}>Eliminar</button></li>)}</ul>
      <div className="admin-tariff-actions"><button type="button" className="outline-button" onClick={saveDraft} disabled={!currency || saveTariffs.isPending}>{saveTariffs.isPending ? "Guardando…" : "Guardar borrador"}</button><button type="button" className="primary-button" onClick={publishDraft} disabled={hasUnsavedChanges || !savedRanges.length || publishTariffs.isPending}>{publishTariffs.isPending ? "Publicando…" : "Publicar costos"}</button></div>
      {tariffNotice && <p className="tariff-success" role="status">{tariffNotice}</p>}
      {tariffError && <p className="file-error" role="alert">{tariffError}</p>}
      <p className="tariff-field-hint">{hasUnsavedChanges ? "Hay cambios sin guardar." : `Borrador guardado${data?.tariffs?.updatedBy ? ` por ${data.tariffs.updatedBy}` : ""}.`}</p>
      <div className="published-tariff-summary"><div className="eyebrow">VERSIÓN PÚBLICA ACTUAL</div>{publishedCurrency && publishedRanges.length ? <><strong>{publishedRanges.length} tramo(s) · {publishedCurrency}</strong><ul>{publishedRanges.map((range) => <li key={range.id}>{formatAmount(range.minimumRevenue, publishedCurrency)} — {range.maximumRevenue === null ? "Sin límite superior" : formatAmount(range.maximumRevenue, publishedCurrency)} · Aplicación {formatAmount(range.applicationFee, publishedCurrency)} · Certificación {formatAmount(range.annualCertificationFee, publishedCurrency)}</li>)}</ul><small>Publicada {data?.tariffs?.publishedAt ? new Date(data.tariffs.publishedAt).toLocaleString("es") : ""}</small></> : <p>Aún no hay costos publicados.</p>}<span className="locked-tag"><IconLock size={13} /> Solo la versión publicada se muestra en /baremos.</span></div>
    </section>

    <section id="admin-manual-panel" className="panel admin-manual-panel" role="tabpanel" aria-labelledby="admin-manual-tab" tabIndex={0} hidden={activeSection !== "manual"}>
      <div className="panel-heading"><div><div className="eyebrow">IDENTIDAD Y RECONOCIMIENTO</div><h2>Manual de Uso del sello de certificación</h2><p>Guarda el documento aprobado como borrador y publícalo explícitamente para hacerlo visible en la página pública.</p></div><IconBook2 size={22} /></div>
      <div className="manual-version-grid">
        <div className="manual-version-card"><span className="public-info-status">{manual?.draftFileName ? "Borrador guardado" : "Sin borrador"}</span><strong>{manual?.draftFileName ?? "Carga un PDF para preparar una versión"}</strong>{manual?.draftUploadedAt && <small>Actualizado {new Date(manual.draftUploadedAt).toLocaleDateString("es")}</small>}</div>
        <div className="manual-version-card"><span className="public-info-status">{manual?.publishedFileName ? "Publicado" : "Sin publicación"}</span><strong>{manual?.publishedFileName ?? "La página pública muestra que el manual está en preparación"}</strong>{manual?.publishedAt && <small>Publicado {new Date(manual.publishedAt).toLocaleDateString("es")}</small>}</div>
      </div>
      <div className="manual-upload-form"><label htmlFor="certification-manual-file">PDF oficial aprobado <span>(PDF, máximo 8 MB)</span><input id="certification-manual-file" type="file" accept="application/pdf,.pdf" onChange={(event) => { const file = event.target.files?.[0] ?? null; setManualError(""); if (file && file.size > 8 * 1024 * 1024) { setManualFile(null); setManualError("El PDF del manual no puede superar 8 MB."); return; } setManualFile(file); }} /></label><div className="manual-actions"><button className="outline-button" type="button" disabled={!manualFile || manualUploading} onClick={saveManualDraft}>{manualUploading ? "Guardando…" : "Guardar como borrador"}</button><button className="primary-button" type="button" disabled={!manual?.draftFileName || Boolean(manualFile) || manualUploading || publishManual.isPending} onClick={publishManualDraft}>{publishManual.isPending ? "Publicando…" : "Publicar manual"}</button></div></div>
      {manualError && <p className="form-error" role="alert">{manualError}</p>}
      {manualNotice && <p className="tariff-success" role="status">{manualNotice}</p>}
      <a className="manual-public-link" href="/manual-de-marca" target="_blank" rel="noreferrer">Ver página pública del manual</a>
      <p className="tariff-field-hint">Subir un borrador no lo hace público; solo la publicación explícita reemplaza el manual vigente.</p>
    </section>
  </div>;
}
