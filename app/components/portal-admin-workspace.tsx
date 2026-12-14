import { useActionMutation, useActionQuery } from "@agent-native/core/client/hooks";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { IconArrowRight, IconBook2, IconChevronDown, IconCreditCard, IconDownload, IconFileText, IconLock } from "@tabler/icons-react";
import { reextractCertificationManual, uploadCertificationManual } from "@/lib/certification-manual";
import { certificationManualSharedContent } from "@/lib/certification-manual-shared-content";
import { getPaymentMailSettings, savePaymentMailSettings } from "@/lib/payments";

import type { CertificationTariffRange } from "../../drizzle/schema";

type TariffRangeDraft = { minimumRevenue: string; maximumRevenue: string; applicationFee: string; annualCertificationFee: string; annualCertificationFeeIsMinimum: boolean };
type CatalogRequirementDraft = { code: string; area: (typeof areas)[number]; title: string; instructions: string; requestedEvidence: string; bitaReference: string };
type CatalogRequirement = { id: string; code: string; area: string; title: string; instructions: string; requestedEvidence: string; bitaReference: string | null; active: boolean };
type CertificationManualSection = { id: string; title: string; body: string };
type CertificationManualContent = { title: string; code: string; version: string; status: string; sections: CertificationManualSection[] };
type CertificationManualSummary = { draftFileName: string | null; draftUploadedAt: string | null; draftTitle: string; draftCode: string; draftVersion: string; draftStatus: string; draftSections: CertificationManualSection[]; draftContentUpdatedBy: string | null; draftContentUpdatedAt: string | null; publishedFileName: string | null; publishedTitle: string | null; publishedCode: string | null; publishedVersion: string | null; publishedStatus: string | null; publishedAt: string | null };
const initialManualContent: CertificationManualContent = { title: "Manual de Uso del Sello de Certificación", code: "CBDB-MUS-001", version: "1.0", status: "Primera versión oficial", sections: [] };
const emptyRangeDraft: TariffRangeDraft = { minimumRevenue: "", maximumRevenue: "", applicationFee: "", annualCertificationFee: "", annualCertificationFeeIsMinimum: false };
const createManualSection = (): CertificationManualSection => ({ id: crypto.randomUUID(), title: "", body: "" });
const areas = ["Gobernanza", "Trabajadores", "Clientes", "Comunidad", "Medio Ambiente"] as const;
const adminSections = ["requirements", "costs", "payments", "exports", "manual"] as const;

export default function PortalAdminWorkspace() {
  const { data, isLoading, error, isFetching, refetch } = useActionQuery("get-administration-data", {});
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSection = adminSections.find((section) => section === searchParams.get("panel")) ?? "requirements";
  const setActiveSection = (section: (typeof adminSections)[number]) => setSearchParams((current) => {
    const next = new URLSearchParams(current);
    next.set("panel", section);
    return next;
  }, { replace: true, preventScrollReset: true });
  const createRequirement = useActionMutation("create-catalog-requirement");
  const updateRequirement = useActionMutation("update-catalog-requirement");
  const setRequirementActive = useActionMutation("set-catalog-requirement-active");
  const [catalogError, setCatalogError] = useState("");
  const [editingRequirementId, setEditingRequirementId] = useState<string | null>(null);
  const [requirementDraft, setRequirementDraft] = useState<CatalogRequirementDraft | null>(null);
  const [code, setCode] = useState("");
  const [area, setArea] = useState<(typeof areas)[number]>("Gobernanza");
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [evidence, setEvidence] = useState("");
  const [bitaReference, setBitaReference] = useState("");
  const saveTariffs = useActionMutation("save-certification-tariffs", { skipActionQueryInvalidation: true });
  const publishTariffs = useActionMutation("publish-certification-tariffs");
  const saveManualContent = useActionMutation("save-certification-manual");
  const publishManual = useActionMutation("publish-certification-manual");
  const [tariffEdits, setTariffEdits] = useState<{ currency: string; ranges: CertificationTariffRange[] } | null>(null);
  const [rangeDraft, setRangeDraft] = useState<TariffRangeDraft>(emptyRangeDraft);
  const [tariffError, setTariffError] = useState("");
  const [tariffNotice, setTariffNotice] = useState("");
  const [paymentRecipient, setPaymentRecipient] = useState("Janeth.perez@jorgealvarado.net");
  const [paymentSender, setPaymentSender] = useState("");
  const [resendApiKey, setResendApiKey] = useState("");
  const [paymentApiKeyConfigured, setPaymentApiKeyConfigured] = useState(false);
  const [paymentSettingsError, setPaymentSettingsError] = useState("");
  const [paymentSettingsNotice, setPaymentSettingsNotice] = useState("");
  const [paymentSettingsLoading, setPaymentSettingsLoading] = useState(true);
  const [paymentSettingsSaving, setPaymentSettingsSaving] = useState(false);
  const [catalogExpanded, setCatalogExpanded] = useState(false);
  const [manualFile, setManualFile] = useState<File | null>(null);
  const [manual, setManual] = useState<CertificationManualSummary | null>(null);
  const [manualContent, setManualContent] = useState<CertificationManualContent>(initialManualContent);
  const [manualError, setManualError] = useState("");
  const [manualNotice, setManualNotice] = useState("");
  const [manualUploading, setManualUploading] = useState(false);
  const [manualReviewPending, setManualReviewPending] = useState(false);

  useEffect(() => {
    const savedManual = data?.manual ?? null;
    const hasCoverOnlyPlaceholder = savedManual?.draftSections.length === 1 && savedManual.draftSections[0].id === "guia-identidad-aplicacion" && savedManual.draftSections[0].body === "Certificación Empresa Con B de Bienestar";
    setManual(savedManual);
    setManualContent(savedManual ? {
      title: savedManual.draftTitle,
      code: savedManual.draftCode,
      version: savedManual.draftVersion,
      status: savedManual.draftStatus,
      sections: hasCoverOnlyPlaceholder ? certificationManualSharedContent.sections : savedManual.draftSections,
    } : initialManualContent);
    setManualReviewPending(Boolean(hasCoverOnlyPlaceholder || (savedManual?.draftUploadedAt && (!savedManual.draftContentUpdatedAt || savedManual.draftUploadedAt >= savedManual.draftContentUpdatedAt))));
    if (hasCoverOnlyPlaceholder) setManualNotice("Se cargó la transcripción del manual adjunto en 20 secciones. Revísala y guarda el borrador antes de publicar.");
  }, [data?.manual]);

  useEffect(() => {
    getPaymentMailSettings().then((settings) => {
      setPaymentRecipient(settings.recipientEmail);
      setPaymentSender(settings.senderEmail);
      setPaymentApiKeyConfigured(settings.apiKeyConfigured);
    }).catch(() => setPaymentSettingsError("No se pudo consultar la configuración de correo.")).finally(() => setPaymentSettingsLoading(false));
  }, []);

  const savedCurrency = data?.tariffs?.draftCurrency ?? "";
  const savedRanges = data?.tariffs?.draftRanges ?? [];
  const currency = tariffEdits?.currency ?? savedCurrency;
  const ranges = tariffEdits?.ranges ?? savedRanges;
  const hasUnsavedChanges = currency !== savedCurrency || JSON.stringify(ranges) !== JSON.stringify(savedRanges);
  const hasUnaddedRange = Object.values(rangeDraft).some(Boolean);
  const hasMinimumFee = ranges.some((range) => range.annualCertificationFeeIsMinimum);
  useEffect(() => {
    if (!hasUnsavedChanges && !hasUnaddedRange) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [hasUnsavedChanges, hasUnaddedRange]);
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
    setTariffEdits({ currency, ranges: [...ranges, {
      id: crypto.randomUUID(),
      minimumRevenue,
      maximumRevenue,
      applicationFee: Number(rangeDraft.applicationFee),
      annualCertificationFee: Number(rangeDraft.annualCertificationFee),
      ...(rangeDraft.annualCertificationFeeIsMinimum ? { annualCertificationFeeIsMinimum: true } : {}),
    }].sort((left, right) => left.minimumRevenue - right.minimumRevenue) });
    setRangeDraft(emptyRangeDraft);
    setTariffError("");
    setTariffNotice("");
  };

  const addRequirement = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCatalogError("");
    try {
      await createRequirement.mutateAsync({ code: code.trim().toUpperCase(), area, title, instructions, requestedEvidence: evidence, bitaReference });
      setCode("");
      setTitle("");
      setInstructions("");
      setEvidence("");
      setBitaReference("");
      setCatalogExpanded(true);
    } catch {
      setCatalogError("No se pudo agregar el requisito. Verifica que el código no exista.");
    }
  };

  const beginRequirementEdit = (requirement: CatalogRequirement) => {
    setEditingRequirementId(requirement.id);
    setRequirementDraft({
      code: requirement.code,
      area: requirement.area as (typeof areas)[number],
      title: requirement.title,
      instructions: requirement.instructions,
      requestedEvidence: requirement.requestedEvidence,
      bitaReference: requirement.bitaReference ?? "",
    });
    setCatalogError("");
  };

  const saveRequirementEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingRequirementId || !requirementDraft) return;
    setCatalogError("");
    try {
      await updateRequirement.mutateAsync({ requirementId: editingRequirementId, ...requirementDraft });
      setEditingRequirementId(null);
      setRequirementDraft(null);
    } catch {
      setCatalogError("No se pudo actualizar el requisito. Verifica que el código no esté usado por otro requisito.");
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
      const { tariffs } = await saveTariffs.mutateAsync({ currency, ranges });
      await queryClient.cancelQueries({ queryKey: ["action", "get-administration-data", {}], exact: true });
      queryClient.setQueryData<typeof data>(["action", "get-administration-data", {}], (current) => current ? { ...current, tariffs } : undefined);
      setTariffEdits((current) => current === tariffEdits ? null : current);
      setTariffNotice("Borrador guardado. Los costos públicos no cambian hasta que los publiques.");
    } catch (error) {
      setTariffError(error && typeof error === "object" && "status" in error && error.status === 400
        ? "No se pudo guardar el borrador. Revisa la moneda y los límites de los tramos."
        : "No se pudo confirmar el guardado. Tus cambios siguen en el formulario; vuelve a intentarlo.");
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

  const savePaymentSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPaymentSettingsError("");
    setPaymentSettingsNotice("");
    setPaymentSettingsSaving(true);
    try {
      const saved = await savePaymentMailSettings({ recipientEmail: paymentRecipient, senderEmail: paymentSender, resendApiKey });
      setPaymentRecipient(saved.recipientEmail);
      setPaymentSender(saved.senderEmail);
      setPaymentApiKeyConfigured(saved.apiKeyConfigured);
      setResendApiKey("");
      setPaymentSettingsNotice("La configuración de avisos de pago se guardó.");
    } catch (error) {
      setPaymentSettingsError(error instanceof Error ? error.message : "No se pudo guardar la configuración de avisos.");
    } finally {
      setPaymentSettingsSaving(false);
    }
  };

  const saveManualDraft = async (reextract = false) => {
    if (!manualFile && !reextract) return;
    setManualError("");
    setManualNotice("");
    setManualUploading(true);
    try {
      const result = reextract ? await reextractCertificationManual() : manualFile ? await uploadCertificationManual(manualFile) : null;
      if (!result) return;
      const { draft, extraction } = result;
      setManual((current) => ({
        ...current,
        draftFileName: draft.draftFileName,
        draftUploadedAt: draft.draftUploadedAt,
        draftTitle: draft.draftTitle,
        draftCode: draft.draftCode,
        draftVersion: draft.draftVersion,
        draftStatus: draft.draftStatus,
        draftSections: draft.draftSections,
        draftContentUpdatedBy: draft.draftContentUpdatedBy,
        draftContentUpdatedAt: draft.draftContentUpdatedAt,
        publishedFileName: current?.publishedFileName ?? null,
        publishedTitle: current?.publishedTitle ?? null,
        publishedCode: current?.publishedCode ?? null,
        publishedVersion: current?.publishedVersion ?? null,
        publishedStatus: current?.publishedStatus ?? null,
        publishedAt: current?.publishedAt ?? null,
      }));
      if (draft.draftSections.length) {
        setManualContent({ title: draft.draftTitle, code: draft.draftCode, version: draft.draftVersion, status: draft.draftStatus, sections: draft.draftSections });
      }
      setManualReviewPending(true);
      setManualFile(null);
      setManualNotice(extraction.warning ?? `Se extrajo texto de ${extraction.pagesWithText} de ${extraction.pageCount} páginas en ${extraction.sectionCount} secciones. Revisa y guarda el borrador; todavía no es público.`);
    } catch (uploadError) {
      setManualError(uploadError instanceof Error ? uploadError.message : "No se pudo guardar el borrador del manual.");
    } finally {
      setManualUploading(false);
    }
  };

  const savedManualContent: CertificationManualContent = manual ? {
    title: manual.draftTitle,
    code: manual.draftCode,
    version: manual.draftVersion,
    status: manual.draftStatus,
    sections: manual.draftSections,
  } : { ...initialManualContent, sections: [] };
  const hasUnsavedManualContent = JSON.stringify(manualContent) !== JSON.stringify(savedManualContent);
  const hasCompleteManualContent = manualContent.sections.length > 0 && manualContent.sections.every((section) => section.title.trim() && section.body.trim());
  const hasSavedManualPdf = Boolean(manual?.draftFileName || manual?.publishedFileName);

  const saveManualContentDraft = async () => {
    setManualError("");
    setManualNotice("");
    try {
      const result = await saveManualContent.mutateAsync(manualContent);
      setManual((current) => ({
        draftFileName: null,
        draftUploadedAt: null,
        draftTitle: result.manual.draftTitle,
        draftCode: result.manual.draftCode,
        draftVersion: result.manual.draftVersion,
        draftStatus: result.manual.draftStatus,
        draftSections: result.manual.draftSections,
        draftContentUpdatedBy: result.manual.draftContentUpdatedBy,
        draftContentUpdatedAt: result.manual.draftContentUpdatedAt,
        publishedFileName: current?.publishedFileName ?? null,
        publishedTitle: current?.publishedTitle ?? null,
        publishedCode: current?.publishedCode ?? null,
        publishedVersion: current?.publishedVersion ?? null,
        publishedStatus: current?.publishedStatus ?? null,
        publishedAt: current?.publishedAt ?? null,
      }));
      setManualReviewPending(false);
      setManualNotice("Contenido guardado como borrador. La página pública no cambia hasta publicarlo.");
    } catch {
      setManualError("No se pudo guardar el contenido del manual.");
    }
  };

  const publishManualDraft = async () => {
    setManualError("");
    setManualNotice("");
    try {
      const result = await publishManual.mutateAsync({});
      setManual((current) => current ? {
        ...current,
        publishedFileName: result.fileName,
        publishedTitle: result.title,
        publishedCode: result.code,
        publishedVersion: result.version,
        publishedStatus: result.status,
        publishedAt: result.publishedAt,
      } : current);
      setManualNotice("El manual se publicó en la página pública.");
    } catch {
      setManualError("Guarda una sección completa antes de publicar el manual.");
    }
  };

  const publishedCurrency = data?.tariffs?.publishedCurrency;
  const publishedRanges = data?.tariffs?.publishedRanges ?? [];

  return <div className="portal-admin-workspace">
    <nav className="admin-submenu" aria-label="Secciones de administración" role="tablist">
      <button id="admin-requirements-tab" type="button" role="tab" aria-selected={activeSection === "requirements"} aria-controls="admin-requirements-panel" className={activeSection === "requirements" ? "is-active" : ""} onClick={() => setActiveSection("requirements")}><IconFileText size={18} /><span>Gestionar requisitos</span></button>
      <button id="admin-costs-tab" type="button" role="tab" aria-selected={activeSection === "costs"} aria-controls="admin-costs-panel" className={activeSection === "costs" ? "is-active" : ""} onClick={() => setActiveSection("costs")}><IconCreditCard size={18} /><span>Gestionar costos</span></button>
      <button id="admin-payments-tab" type="button" role="tab" aria-selected={activeSection === "payments"} aria-controls="admin-payments-panel" className={activeSection === "payments" ? "is-active" : ""} onClick={() => setActiveSection("payments")}><IconCreditCard size={18} /><span>Pagos manuales</span></button>
      <button id="admin-exports-tab" type="button" role="tab" aria-selected={activeSection === "exports"} aria-controls="admin-exports-panel" className={activeSection === "exports" ? "is-active" : ""} onClick={() => setActiveSection("exports")}><IconDownload size={18} /><span>Exportar datos</span></button>
      <button id="admin-manual-tab" type="button" role="tab" aria-selected={activeSection === "manual"} aria-controls="admin-manual-panel" className={activeSection === "manual" ? "is-active" : ""} onClick={() => setActiveSection("manual")}><IconBook2 size={18} /><span>Manual de Uso de Sello de certificación</span></button>
    </nav>
    <section id="admin-requirements-panel" className="panel admin-requirements-panel" role="tabpanel" aria-labelledby="admin-requirements-tab" tabIndex={0} hidden={activeSection !== "requirements"}>
      <div className="panel-heading"><div><div className="eyebrow">CATÁLOGO DE IMPACTO</div><h2>Gestionar requisitos</h2><p>Agrega requisitos y archiva o reactiva entradas sin borrar el historial.</p></div></div>
      <form className="requirement-admin-form" onSubmit={addRequirement}>
        <label htmlFor="admin-requirement-code">Código</label><input id="admin-requirement-code" required maxLength={24} value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="Ej. GOB-13" />
        <label htmlFor="admin-requirement-area">Área</label><select id="admin-requirement-area" value={area} onChange={(event) => setArea(event.target.value as (typeof areas)[number])}>{areas.map((item) => <option key={item}>{item}</option>)}</select>
        <label htmlFor="admin-requirement-title">Nombre del requisito</label><input id="admin-requirement-title" required maxLength={300} value={title} onChange={(event) => setTitle(event.target.value)} />
        <label htmlFor="admin-requirement-evidence">Evidencia solicitada</label><input id="admin-requirement-evidence" required maxLength={1000} value={evidence} onChange={(event) => setEvidence(event.target.value)} />
        <label htmlFor="admin-requirement-bita-reference">Campos de Bítaca (opcional)</label><input id="admin-requirement-bita-reference" maxLength={1000} value={bitaReference} onChange={(event) => setBitaReference(event.target.value)} placeholder="Nombres de la columna Campo, separados por comas" />
        <label htmlFor="admin-requirement-instructions">Instrucciones</label><textarea id="admin-requirement-instructions" required maxLength={5000} rows={4} value={instructions} onChange={(event) => setInstructions(event.target.value)} />
        {catalogError && <p className="form-error" role="alert">{catalogError}</p>}
        <button className="primary-button" type="submit" disabled={createRequirement.isPending}>{createRequirement.isPending ? "Guardando…" : "Agregar al catálogo"}<IconArrowRight size={17} /></button>
      </form>
      <button className="admin-catalog-toggle" type="button" aria-expanded={catalogExpanded} aria-controls="admin-catalog-list" onClick={() => setCatalogExpanded((expanded) => !expanded)}><span>Lista del catálogo <small>{data?.requirements.length ?? 0} requisitos</small></span><IconChevronDown size={18} /></button>
      <div id="admin-catalog-list" className="admin-catalog-list" hidden={!catalogExpanded}>
        {data?.requirements.map((requirement) => <article className={`admin-catalog-item ${requirement.active ? "" : "is-archived"}`} key={requirement.id}>
          {editingRequirementId === requirement.id && requirementDraft ? <form className="requirement-admin-form admin-catalog-edit-form" onSubmit={saveRequirementEdit}>
            <div className="admin-catalog-edit-heading"><strong>Editar {requirement.code}</strong><button type="button" className="outline-button small" onClick={() => { setEditingRequirementId(null); setRequirementDraft(null); }}>Cancelar</button></div>
            <label htmlFor={`edit-requirement-code-${requirement.id}`}>Código</label><input id={`edit-requirement-code-${requirement.id}`} required maxLength={24} value={requirementDraft.code} onChange={(event) => setRequirementDraft((current) => current ? { ...current, code: event.target.value.toUpperCase() } : current)} />
            <label htmlFor={`edit-requirement-area-${requirement.id}`}>Área</label><select id={`edit-requirement-area-${requirement.id}`} value={requirementDraft.area} onChange={(event) => setRequirementDraft((current) => current ? { ...current, area: event.target.value as (typeof areas)[number] } : current)}>{areas.map((item) => <option key={item}>{item}</option>)}</select>
            <label htmlFor={`edit-requirement-title-${requirement.id}`}>Nombre del requisito</label><input id={`edit-requirement-title-${requirement.id}`} required maxLength={300} value={requirementDraft.title} onChange={(event) => setRequirementDraft((current) => current ? { ...current, title: event.target.value } : current)} />
            <label htmlFor={`edit-requirement-evidence-${requirement.id}`}>Evidencia solicitada</label><input id={`edit-requirement-evidence-${requirement.id}`} required maxLength={1000} value={requirementDraft.requestedEvidence} onChange={(event) => setRequirementDraft((current) => current ? { ...current, requestedEvidence: event.target.value } : current)} />
            <label htmlFor={`edit-requirement-bita-reference-${requirement.id}`}>Campos de Bítaca (opcional)</label><input id={`edit-requirement-bita-reference-${requirement.id}`} maxLength={1000} value={requirementDraft.bitaReference} onChange={(event) => setRequirementDraft((current) => current ? { ...current, bitaReference: event.target.value } : current)} placeholder="Nombres de la columna Campo, separados por comas" />
            <label htmlFor={`edit-requirement-instructions-${requirement.id}`}>Instrucciones</label><textarea id={`edit-requirement-instructions-${requirement.id}`} required maxLength={5000} rows={4} value={requirementDraft.instructions} onChange={(event) => setRequirementDraft((current) => current ? { ...current, instructions: event.target.value } : current)} />
            <button className="primary-button" type="submit" disabled={updateRequirement.isPending}>{updateRequirement.isPending ? "Guardando…" : "Guardar cambios"}<IconArrowRight size={17} /></button>
          </form> : <><div><span>{requirement.area} · {requirement.code}</span><strong>{requirement.title}</strong>{!requirement.active && <small>Archivado</small>}</div><div className="admin-catalog-item-actions"><button type="button" className="outline-button small" onClick={() => beginRequirementEdit(requirement)}>Editar</button><button type="button" className="outline-button small" disabled={setRequirementActive.isPending} onClick={() => toggleRequirement(requirement.id, !requirement.active)}>{requirement.active ? "Archivar" : "Reactivar"}</button></div></>}
        </article>)}
        {!isLoading && !data?.requirements.length && <p className="tariff-field-hint">No hay requisitos en el catálogo.</p>}
      </div>
      {error && <p className="form-error" role="alert">No se pudo cargar la configuración de Administración.</p>}
    </section>

    <section id="admin-costs-panel" className="panel tariff-configuration-panel" role="tabpanel" aria-labelledby="admin-costs-tab" tabIndex={0} hidden={activeSection !== "costs"}>
      <div className="panel-heading"><div><div className="eyebrow">COSTOS DE APLICACIÓN Y CERTIFICACIÓN</div><h2>Tramos por ingresos anuales</h2><p>Los cambios se guardan como borrador y requieren publicación explícita.</p></div><IconCreditCard size={22} /></div>
      {isLoading && <p className="tariff-field-hint" role="status">Cargando el borrador de costos…</p>}
      {error && <div role="alert"><p className="form-error">No se pudo actualizar la configuración de costos.</p><button className="outline-button small" type="button" disabled={isFetching} onClick={() => void refetch()}>Reintentar carga de costos</button></div>}
      <label className="tariff-currency-label">Moneda (código ISO 4217)<input disabled={!data || ranges.length > 0} required minLength={3} maxLength={3} pattern="[A-Za-z]{3}" value={currency} onChange={(event) => setTariffEdits({ currency: event.target.value.toUpperCase(), ranges })} placeholder="USD, EUR…" /></label>
      {ranges.length > 0 && <p className="tariff-field-hint">Para cambiar la moneda, elimina primero los tramos existentes.</p>}
      <form className="tariff-form" onSubmit={addRange}>
        <div className="tariff-field-grid">
          <label>Ingreso anual desde<div className="tariff-amount-input"><span aria-hidden="true">$</span><input type="number" min="0" step="0.01" required value={rangeDraft.minimumRevenue} onChange={(event) => setRangeDraft((current) => ({ ...current, minimumRevenue: event.target.value }))} /></div></label>
          <label>Ingreso anual hasta<div className="tariff-amount-input"><span aria-hidden="true">$</span><input type="number" min={rangeDraft.minimumRevenue || "0"} step="0.01" value={rangeDraft.maximumRevenue} onChange={(event) => setRangeDraft((current) => ({ ...current, maximumRevenue: event.target.value }))} placeholder="Sin límite superior" /></div></label>
          <label>Arancel de aplicación<div className="tariff-amount-input"><span aria-hidden="true">$</span><input type="number" min="0" step="0.01" required value={rangeDraft.applicationFee} onChange={(event) => setRangeDraft((current) => ({ ...current, applicationFee: event.target.value }))} /></div></label>
          <label>{rangeDraft.annualCertificationFeeIsMinimum ? "Certificación anual desde" : "Certificación anual"}<div className="tariff-amount-input"><span aria-hidden="true">$</span><input type="number" min="0" step="0.01" required value={rangeDraft.annualCertificationFee} onChange={(event) => setRangeDraft((current) => ({ ...current, annualCertificationFee: event.target.value }))} /></div></label>
          <label>Tipo de tarifa anual<select value={rangeDraft.annualCertificationFeeIsMinimum ? "minimum" : "fixed"} onChange={(event) => setRangeDraft((current) => ({ ...current, annualCertificationFeeIsMinimum: event.target.value === "minimum" }))}><option value="fixed">Importe fijo</option><option value="minimum">Desde (pendiente de definir)</option></select></label>
        </div>
        <button type="submit" className="primary-button small" disabled={!data || !currency}>Agregar tramo</button>
      </form>
      <ul className="tariff-range-list">{ranges.map((range) => <li className="tariff-range-card" key={range.id}><div><strong>{formatAmount(range.minimumRevenue, currency)} — {range.maximumRevenue === null ? "Sin límite superior" : formatAmount(range.maximumRevenue, currency)}</strong><span>Aplicación: {formatAmount(range.applicationFee, currency)}</span><span>Certificación anual: {range.annualCertificationFeeIsMinimum ? "Desde " : ""}{formatAmount(range.annualCertificationFee, currency)}</span></div><button type="button" className="file-remove-button" aria-label="Eliminar tramo" onClick={() => { setTariffEdits({ currency, ranges: ranges.filter((item) => item.id !== range.id) }); setTariffNotice(""); }}>Eliminar</button></li>)}</ul>
      <div className="admin-tariff-actions"><button type="button" className="outline-button" onClick={saveDraft} disabled={!data || !currency || saveTariffs.isPending || publishTariffs.isPending}>{saveTariffs.isPending ? "Guardando…" : "Guardar borrador"}</button><button type="button" className="primary-button" onClick={publishDraft} disabled={hasUnsavedChanges || hasUnaddedRange || hasMinimumFee || !savedRanges.length || saveTariffs.isPending || publishTariffs.isPending}>{publishTariffs.isPending ? "Publicando…" : "Publicar costos"}</button></div>
      {tariffNotice && <p className="tariff-success" role="status">{tariffNotice}</p>}
      {tariffError && <p className="file-error" role="alert">{tariffError}</p>}
      {hasMinimumFee && <p className="tariff-field-hint">Puedes guardar el borrador. Para publicarlo, define la tarifa definitiva de cada tramo que indica «Desde».</p>}
      <p className="tariff-field-hint">{hasUnaddedRange ? "Pulsa «Agregar tramo» para incluir los importes del formulario en el borrador." : hasUnsavedChanges ? "Hay cambios sin guardar." : data?.tariffs ? `Borrador guardado${data.tariffs.updatedBy ? ` por ${data.tariffs.updatedBy}` : ""}.` : ""}</p>
      <div className="published-tariff-summary"><div className="eyebrow">VERSIÓN PÚBLICA ACTUAL</div>{publishedCurrency && publishedRanges.length ? <><strong>{publishedRanges.length} tramo(s) · {publishedCurrency}</strong><ul>{publishedRanges.map((range) => <li key={range.id}>{formatAmount(range.minimumRevenue, publishedCurrency)} — {range.maximumRevenue === null ? "Sin límite superior" : formatAmount(range.maximumRevenue, publishedCurrency)} · Aplicación {formatAmount(range.applicationFee, publishedCurrency)} · Certificación {formatAmount(range.annualCertificationFee, publishedCurrency)}</li>)}</ul><small>Publicada {data?.tariffs?.publishedAt ? new Date(data.tariffs.publishedAt).toLocaleString("es") : ""}</small></> : <p>Aún no hay costos publicados.</p>}<span className="locked-tag"><IconLock size={13} /> Solo la versión publicada se muestra en /baremos.</span></div>
    </section>

    <section id="admin-payments-panel" className="panel admin-payments-panel" role="tabpanel" aria-labelledby="admin-payments-tab" tabIndex={0} hidden={activeSection !== "payments"}>
      <div className="panel-heading"><div><div className="eyebrow">NOTIFICACIONES DE PAGOS</div><h2>Comprobantes y correo institucional</h2><p>Los comprobantes se guardan de forma privada y el estado del pago siempre requiere revisión humana.</p></div><IconCreditCard size={22} /></div>
      <form className="admin-payment-settings-form" onSubmit={savePaymentSettings}>
        <label htmlFor="payment-recipient-email">Correo destinatario<input id="payment-recipient-email" type="email" required value={paymentRecipient} onChange={(event) => setPaymentRecipient(event.target.value)} /></label>
        <label htmlFor="payment-sender-email">Remitente verificado en Resend<input id="payment-sender-email" type="email" required value={paymentSender} onChange={(event) => setPaymentSender(event.target.value)} placeholder="pagos@dominio-institucional.org" /></label>
        <p className="tariff-field-hint">El remitente debe pertenecer a un dominio verificado en Resend. El correo de acceso a Resend no tiene que ser el remitente.</p>
        <label htmlFor="resend-api-key">Clave API de Resend<input id="resend-api-key" type="password" autoComplete="new-password" value={resendApiKey} onChange={(event) => setResendApiKey(event.target.value)} placeholder={paymentApiKeyConfigured ? "Clave guardada de forma cifrada; deja vacío para conservarla" : "re_…"} /></label>
        {paymentApiKeyConfigured && <span className="locked-tag"><IconLock size={13} /> Clave configurada y almacenada cifrada</span>}
        {paymentSettingsError && <p className="form-error" role="alert">{paymentSettingsError}</p>}
        <button className="primary-button small" type="submit" disabled={paymentSettingsSaving || paymentSettingsLoading}>{paymentSettingsSaving ? "Guardando…" : "Guardar configuración"}</button>
      </form>
      {paymentSettingsNotice && <p className="tariff-success" role="status">{paymentSettingsNotice}</p>}
      {paymentSettingsLoading && <p className="tariff-field-hint">Consultando configuración…</p>}
    </section>

    <section id="admin-exports-panel" className="panel admin-export-panel" role="tabpanel" aria-labelledby="admin-exports-tab" tabIndex={0} hidden={activeSection !== "exports"}>
      <div className="panel-heading"><div><div className="eyebrow">MIGRACIÓN DE DATOS</div><h2>Exportar registros de Neon</h2><p>Descarga cada tabla como CSV conservando sus IDs. Los archivos no modifican la base de datos.</p></div><IconDownload size={22} /></div>
      <div className="admin-tariff-actions">
        <a className="outline-button" href="/api/admin/export/organizations"><IconDownload size={16} /> Organizaciones</a>
        <a className="outline-button" href="/api/admin/export/dossiers"><IconDownload size={16} /> Expedientes</a>
        <a className="outline-button" href="/api/admin/export/requirements"><IconDownload size={16} /> Requisitos para comparar IDs</a>
        <a className="outline-button" href="/api/admin/export/dossierRequirements"><IconDownload size={16} /> Asignaciones de requisitos</a>
        <a className="outline-button" href="/api/admin/export/portalRoles"><IconDownload size={16} /> Roles para comparar</a>
        <a className="outline-button" href="/api/admin/export/bitaReports"><IconDownload size={16} /> Reportes Bítaca</a>
      </div>
      <p className="tariff-field-hint">Importa primero organizaciones y expedientes; luego las asignaciones y reportes. Usa requisitos y roles solo para comparar, no los dupliques.</p>
      <p className="tariff-field-hint">Los archivos pueden contener datos privados. Impórtalos directamente en Supabase; no los abras en Excel u otra hoja de cálculo.</p>
    </section>

    <section id="admin-manual-panel" className="panel admin-manual-panel" role="tabpanel" aria-labelledby="admin-manual-tab" tabIndex={0} hidden={activeSection !== "manual"}>
      <div className="panel-heading"><div><div className="eyebrow">IDENTIDAD Y RECONOCIMIENTO</div><h2>Manual de Uso del Sello de Certificación</h2><p>Guarda el documento aprobado como borrador y publícalo explícitamente para hacerlo visible en la página pública.</p></div><IconBook2 size={22} /></div>
      <div className="manual-version-grid">
        <div className="manual-version-card"><span className="public-info-status">Borrador editable</span><strong>{manualContent.title}</strong><small>{manualContent.code} · Versión {manualContent.version} · {manualContent.status}</small>{manual?.draftContentUpdatedAt && <small>Contenido actualizado {new Date(manual.draftContentUpdatedAt).toLocaleDateString("es")}</small>}</div>
        <div className="manual-version-card"><span className="public-info-status">{manual?.publishedAt ? "Publicado" : "Sin publicación"}</span><strong>{manual?.publishedTitle ?? "La página pública espera su primera publicación"}</strong><small>{manual?.publishedCode ? `${manual.publishedCode} · Versión ${manual.publishedVersion} · ${manual.publishedStatus}` : "Solo se mostrará la versión publicada"}</small>{manual?.publishedAt && <small>Publicado {new Date(manual.publishedAt).toLocaleDateString("es")}</small>}</div>
      </div>
      <div className="manual-content-editor">
        <div className="manual-editor-heading"><div><h3>Contenido del manual</h3><p>Al cargar el PDF, se extrae el texto seleccionable de todas sus páginas y se organiza en secciones editables. Revisa el resultado y publícalo solo cuando esté aprobado.</p></div></div>
        <button className="outline-button" type="button" onClick={() => { setManualContent(certificationManualSharedContent); setManualReviewPending(true); setManualNotice("Se cargó la transcripción del PDF adjunto en 20 secciones. Revisa el contenido y guarda el borrador; todavía no es público."); }}>Cargar transcripción del PDF adjunto</button>
        <div className="manual-metadata-fields">
          <label>Título<input maxLength={200} value={manualContent.title} onChange={(event) => setManualContent((current) => ({ ...current, title: event.target.value }))} /></label>
          <label>Código<input maxLength={50} value={manualContent.code} onChange={(event) => setManualContent((current) => ({ ...current, code: event.target.value }))} /></label>
          <label>Versión<input maxLength={30} value={manualContent.version} onChange={(event) => setManualContent((current) => ({ ...current, version: event.target.value }))} /></label>
          <label>Estado<input maxLength={80} value={manualContent.status} onChange={(event) => setManualContent((current) => ({ ...current, status: event.target.value }))} /></label>
        </div>
        <div className="manual-section-editor-list">{manualContent.sections.map((section, index) => <article className="manual-section-editor" key={section.id}>
          <div className="manual-section-editor-top"><strong>Sección {index + 1}</strong><button type="button" className="file-remove-button" onClick={() => setManualContent((current) => ({ ...current, sections: current.sections.filter((item) => item.id !== section.id) }))}>Eliminar</button></div>
          <label>Título de la sección<input required maxLength={160} value={section.title} onChange={(event) => setManualContent((current) => ({ ...current, sections: current.sections.map((item) => item.id === section.id ? { ...item, title: event.target.value } : item) }))} /></label>
          <label>Contenido oficial<textarea required maxLength={20000} rows={6} placeholder="Escribe el texto aprobado. Separa los párrafos con una línea en blanco." value={section.body} onChange={(event) => setManualContent((current) => ({ ...current, sections: current.sections.map((item) => item.id === section.id ? { ...item, body: event.target.value } : item) }))} /></label>
        </article>)}</div>
        <button type="button" className="outline-button" onClick={() => setManualContent((current) => ({ ...current, sections: [...current.sections, createManualSection()] }))}>Añadir sección</button>
        <div className="manual-actions"><button className="outline-button" type="button" disabled={(!hasUnsavedManualContent && !manualReviewPending) || saveManualContent.isPending || !hasCompleteManualContent} onClick={saveManualContentDraft}>{saveManualContent.isPending ? "Guardando…" : "Guardar borrador del contenido"}</button><button className="primary-button" type="button" disabled={hasUnsavedManualContent || !hasCompleteManualContent || manualReviewPending || publishManual.isPending} onClick={publishManualDraft}>{publishManual.isPending ? "Publicando…" : "Publicar página"}</button></div>
        <p className="tariff-field-hint">{!manualContent.sections.length ? "Todavía no hay texto extraído; la portada no contiene las reglas del sello." : manualReviewPending ? "Revisa cada sección extraída y guarda el borrador antes de publicarlo." : hasUnsavedManualContent ? "Hay cambios sin guardar." : !hasCompleteManualContent ? "Completa el título y el contenido de cada sección." : "El borrador está completo y listo para publicación."}</p>
      </div>
      <div className="manual-upload-form"><label htmlFor="certification-manual-file">Cargar el manual completo en PDF <span>(PDF, máximo 8 MB; se extraerá el texto y el original quedará disponible como descarga)</span><input id="certification-manual-file" type="file" accept="application/pdf,.pdf" onChange={(event) => { const file = event.target.files?.[0] ?? null; setManualError(""); if (file && file.size > 8 * 1024 * 1024) { setManualFile(null); setManualError("El PDF del manual no puede superar 8 MB."); return; } setManualFile(file); }} /></label><div className="manual-actions">{hasSavedManualPdf && <button className="outline-button" type="button" disabled={manualUploading} onClick={() => saveManualDraft(true)}>{manualUploading ? "Extrayendo texto…" : "Volver a extraer el PDF guardado"}</button>}<button className="outline-button" type="button" disabled={!manualFile || manualUploading} onClick={() => saveManualDraft()}>{manualUploading ? "Extrayendo texto…" : "Extraer y guardar borrador"}</button></div></div>
      {manualError && <p className="form-error" role="alert">{manualError}</p>}
      {manualNotice && <p className="tariff-success" role="status">{manualNotice}</p>}
      <a className="manual-public-link" href="/manual-de-marca" target="_blank" rel="noreferrer">Ver página pública del manual</a>
      <p className="tariff-field-hint">Subir un borrador no lo hace público; solo la publicación explícita reemplaza el manual vigente.</p>
    </section>

  </div>;
}
