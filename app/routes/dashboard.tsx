import { useState } from "react";
import { IconArrowRight, IconBuilding, IconChevronDown, IconChevronRight, IconClock, IconCreditCard, IconFileCheck, IconFileText, IconLayoutDashboard, IconLock, IconMenu2, IconSearch, IconShieldCheck, IconX } from "@tabler/icons-react";

const sections = ["Inicio", "Expediente", "Pagos", "Certificación", "Perfil institucional"] as const;
type Section = (typeof sections)[number];
type Area = "Todas" | "Gobernanza" | "Trabajadores" | "Comunidad" | "Medio Ambiente" | "Clientes";

const areas: Area[] = ["Todas", "Gobernanza", "Trabajadores", "Comunidad", "Medio Ambiente", "Clientes"];
const areaColors: Record<string, string> = {
  Gobernanza: "area-green",
  Trabajadores: "area-blue",
  Comunidad: "area-violet",
  "Medio Ambiente": "area-amber",
  Clientes: "area-rose",
};
const sectionIcons = {
  Inicio: IconLayoutDashboard,
  Expediente: IconFileText,
  Pagos: IconCreditCard,
  Certificación: IconShieldCheck,
  "Perfil institucional": IconBuilding,
};
const requirements = [
  { area: "Gobernanza", code: "GOB-01", title: "Política de bienestar organizacional" },
  { area: "Trabajadores", code: "TRA-01", title: "Programa de salud y bienestar" },
  { area: "Comunidad", code: "COM-01", title: "Iniciativas de impacto comunitario" },
  { area: "Medio Ambiente", code: "AMB-01", title: "Gestión de impactos ambientales" },
  { area: "Clientes", code: "CLI-01", title: "Información clara sobre productos y servicios" },
];

export function meta() {
  return [{ title: "Demostración · Empresa Con B de Bienestar" }];
}

export default function DashboardRoute() {
  const [activeSection, setActiveSection] = useState<Section>("Expediente");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [activeArea, setActiveArea] = useState<Area>("Todas");
  const [selectedFilesByRequirement, setSelectedFilesByRequirement] = useState<Record<string, File[]>>({});
  const [fileErrors, setFileErrors] = useState<Record<string, string>>({});
  const filteredRequirements = requirements.filter((item) => {
    const matchesArea = activeArea === "Todas" || item.area === activeArea;
    const matchesSearch = `${item.title} ${item.area} ${item.code}`.toLowerCase().includes(search.toLowerCase());
    return matchesArea && matchesSearch;
  });
  const selectSection = (section: Section) => {
    setActiveSection(section);
    setMobileOpen(false);
  };
  const addFiles = (code: string, fileList: FileList | null) => {
    const currentFiles = selectedFilesByRequirement[code] ?? [];
    const acceptedFiles: File[] = [];
    let error = "";
    for (const file of Array.from(fileList ?? [])) {
      if (file.size > 20 * 1024 * 1024) {
        error = `${file.name} supera el límite de 20 MB.`;
        continue;
      }
      if (currentFiles.length + acceptedFiles.length >= 5) {
        error = "Puedes seleccionar hasta 5 archivos por requisito.";
        continue;
      }
      acceptedFiles.push(file);
    }
    if (acceptedFiles.length) {
      setSelectedFilesByRequirement((current) => ({ ...current, [code]: [...(current[code] ?? []), ...acceptedFiles] }));
    }
    setFileErrors((current) => ({ ...current, [code]: error }));
  };
  const removeFile = (code: string, index: number) => {
    setSelectedFilesByRequirement((current) => ({ ...current, [code]: (current[code] ?? []).filter((_, fileIndex) => fileIndex !== index) }));
    setFileErrors((current) => ({ ...current, [code]: "" }));
  };

  return (
    <div className="portal-shell">
      <aside className={`portal-sidebar ${mobileOpen ? "is-open" : ""}`}>
        <div className="brand-lockup">
          <div className="brand-mark">B</div>
          <div><div className="brand-name">Con B de Bienestar</div><div className="brand-caption">Portal de certificación</div></div>
          <button className="icon-button sidebar-close" aria-label="Cerrar menú" onClick={() => setMobileOpen(false)}><IconX size={18} /></button>
        </div>
        <div className="workspace-label">VISTA DE EJEMPLO</div>
        <div className="org-switcher"><span className="org-avatar">E</span><span className="org-switcher-copy"><strong>Empresa de ejemplo</strong><small>Expediente demostrativo</small></span><IconChevronRight size={15} /></div>
        <div className="nav-section-label">PORTAL</div>
        <nav className="side-nav" aria-label="Navegación de demostración">
          {sections.map((section) => {
            const Icon = sectionIcons[section];
            return <button key={section} className={`nav-item ${activeSection === section ? "active" : ""}`} aria-current={activeSection === section ? "page" : undefined} onClick={() => selectSection(section)}><Icon size={19} stroke={1.7} /><span>{section}</span>{section === "Expediente" && <span className="nav-badge">5</span>}</button>;
          })}
        </nav>
        <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><IconLock size={18} /></div><strong>Demostración segura</strong><p>Datos ficticios; los cambios no se guardan.</p></div></div>
      </aside>

      <main className="portal-main">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label="Abrir menú" onClick={() => setMobileOpen(true)}><IconMenu2 size={20} /></button>
          <div className="breadcrumbs"><span>Demostración</span><IconChevronRight size={15} /><strong>{activeSection}</strong></div>
          <div className="topbar-actions"><span className="updated-pill">DATOS FICTICIOS</span><a className="topbar-account" href="/sign-in">Ir al acceso</a></div>
        </header>
        <div className="page-content">
          <div className="welcome-row"><div><div className="eyebrow">VISTA DE DEMOSTRACIÓN</div><h1>{activeSection === "Inicio" ? "Bienvenida a tu espacio" : activeSection}<span className="title-period">.</span></h1><p className="page-intro">Explora cada sección del portal de Empresa Con B de Bienestar.</p></div><div className="updated-pill"><span className="live-dot" /> 5 requisitos de muestra</div></div>

          {activeSection === "Inicio" && <>
            <section className="status-banner"><div className="status-icon"><IconClock size={21} /></div><div className="status-copy"><div className="status-heading">Expediente en preparación <span className="status-tag">Borrador</span></div><p>El reconocimiento aún no ha sido otorgado. La decisión corresponde al proceso de evaluación de CBDB.</p></div><button className="text-action" onClick={() => selectSection("Expediente")}>Ver expediente <IconArrowRight size={16} /></button></section>
            <div className="metrics-grid">
              <article className="metric-card"><span className="metric-icon metric-green"><IconFileText size={19} /></span><span className="metric-label">REQUISITOS DE MUESTRA</span><strong>5</strong><small>Uno por cada área de impacto</small></article>
              <article className="metric-card"><span className="metric-icon metric-amber"><IconFileCheck size={19} /></span><span className="metric-label">EVIDENCIAS ENVIADAS</span><strong>0</strong><small>La carga no está conectada</small></article>
              <article className="metric-card"><span className="metric-icon metric-blue"><IconCreditCard size={19} /></span><span className="metric-label">PAGO DE APLICACIÓN</span><strong className="metric-state">No habilitado</strong><small>Verificación manual por CBDB</small></article>
              <article className="metric-card"><span className="metric-icon metric-violet"><IconShieldCheck size={19} /></span><span className="metric-label">RECONOCIMIENTO</span><strong className="metric-state">No otorgado</strong><small>Requiere evaluación y aprobación</small></article>
            </div>
            <section className="content-grid">
              <div className="panel requirements-panel"><div className="panel-heading"><div><div className="eyebrow">PREPARA TU EXPEDIENTE</div><h2>Requisitos de evidencia</h2><p>Un ejemplo de cada área para recorrer la interfaz.</p></div><button className="outline-button" onClick={() => selectSection("Expediente")}>Ver expediente <IconArrowRight size={15} /></button></div>
                <div className="checklist-preview">{requirements.slice(0, 3).map((item) => <div className="preview-row" key={item.code}><div className="file-icon"><IconFileText size={17} /></div><div className="preview-copy"><strong>{item.title}</strong><small>{item.area} · {item.code}</small></div><span className="pending-state">Pendiente</span></div>)}</div>
                <button className="panel-footer-link" onClick={() => selectSection("Expediente")}>Explorar requisitos de muestra <IconArrowRight size={15} /></button>
              </div>
              <div className="right-column"><div className="panel next-panel"><div className="eyebrow">SIGUIENTE PASO</div><div className="next-icon"><IconFileText size={20} /></div><h2>Conoce tus requisitos</h2><p>Busca y filtra los ejemplos del expediente.</p><button className="primary-button small" onClick={() => selectSection("Expediente")}>Ir al expediente <IconArrowRight size={16} /></button></div><div className="privacy-note"><IconLock size={17} /><p><strong>Archivos no habilitados</strong><br />Esta demo no recibe documentos.</p></div></div>
            </section>
          </>}

          {activeSection === "Expediente" && <>
            <div className="dossier-summary"><div><span className="eyebrow">ORGANIZACIÓN</span><strong>Empresa de ejemplo</strong></div><div><span className="eyebrow">ESTADO</span><strong className="neutral-status"><IconClock size={16} /> Borrador</strong></div><div><span className="eyebrow">EVIDENCIAS</span><strong>0 enviadas <span className="muted">de 5 ejemplos</span></strong></div></div>
            <div className="catalog-toolbar"><div className="search-box"><IconSearch size={17} /><input aria-label="Buscar requisito de muestra" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por título, área o código…" /></div><div className="select-wrap"><select aria-label="Filtrar ejemplos por área" value={activeArea} onChange={(event) => setActiveArea(event.target.value as Area)}>{areas.map((area) => <option key={area}>{area}</option>)}</select><IconChevronDown size={15} /></div></div>
            <div className="catalog-list">{filteredRequirements.map((item, index) => <details key={item.code} className="requirement-card" open={index === 0}><summary><div className={`area-badge ${areaColors[item.area]}`}>{item.area}</div><div className="requirement-main"><strong>{item.title}</strong><span>{item.code} · Requisito de ejemplo</span></div><span className="requirement-pending"><span />Pendiente</span><IconChevronDown className="requirement-chevron" size={17} /></summary><div className="requirement-details"><p>La organización prepara esta evidencia para que el equipo evaluador pueda revisarla.</p><div className="detail-grid"><div><span>ÁREA</span><p>{item.area}</p></div><div><span>ESTADO</span><p>Pendiente de carga</p></div></div><div className="upload-placeholder"><IconFileCheck size={16} /><div className="upload-content"><strong>Archivos de prueba · no se envían</strong><p>PDF, DOCX, XLSX, JPG o PNG · máximo 5 archivos de 20 MB por requisito. La selección solo vive en esta sesión.</p><label className="file-select-button" htmlFor={`files-${item.code}`}>Seleccionar archivos</label><input className="file-picker-input" id={`files-${item.code}`} type="file" accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png" multiple onChange={(event) => { addFiles(item.code, event.currentTarget.files); event.currentTarget.value = ""; }} />{fileErrors[item.code] && <p className="file-error" role="alert">{fileErrors[item.code]}</p>}{(selectedFilesByRequirement[item.code] ?? []).length > 0 && <ul className="file-list">{selectedFilesByRequirement[item.code].map((file, index) => <li key={`${file.name}-${index}`}><span>{file.name} · {(file.size / (1024 * 1024)).toFixed(2)} MB</span><button type="button" className="file-remove-button" onClick={() => removeFile(item.code, index)}>Quitar</button></li>)}</ul>}</div></div></div></details>)}{filteredRequirements.length === 0 && <div className="no-results">No hay ejemplos que coincidan con la búsqueda.</div>}</div>
          </>}

          {activeSection === "Pagos" && <>
            <div className="payment-flow-card"><div className="payment-flow-head"><div className="metric-icon metric-amber"><IconCreditCard size={20} /></div><div><h2>Comprobantes y revisión manual</h2><p>El personal autorizado de CBDB verificaría cada comprobante antes de cambiar el estado.</p></div></div>
              <div className="human-review-note"><IconLock size={17} /><p><strong>La recepción del comprobante no confirma el pago.</strong><br />La validación y el cambio de estado requieren una decisión humana registrada.</p></div>
              <div className="payment-steps"><div><span>01</span><strong>Arancel de aplicación</strong><small>Importe definido por el baremo vigente.</small></div><div><span>02</span><strong>Comprobante</strong><small>La carga privada todavía no está habilitada.</small></div><div><span>03</span><strong>Revisión CBDB</strong><small>La decisión se notificaría a la organización.</small></div></div>
              <div className="storage-blocker"><IconFileCheck size={19} /><div><strong>Envío de comprobantes pendiente</strong><p>Faltan almacenamiento privado y correo institucional. No se envía ni se guarda ningún archivo desde esta vista.</p></div></div>
            </div>
            <div className="dossier-summary payment-status-row"><div><span className="eyebrow">APLICACIÓN</span><strong>No habilitado</strong></div><div><span className="eyebrow">CERTIFICACIÓN ANUAL</span><strong>No habilitado</strong></div><div><span className="eyebrow">VERIFICACIÓN</span><strong>Pendiente de configuración</strong></div></div>
          </>}

          {activeSection === "Certificación" && <>
            <div className="empty-panel certification-empty"><div className="cert-seal"><IconShieldCheck size={27} /></div><span className="eyebrow">RECONOCIMIENTO AÚN NO OTORGADO</span><h2>El proceso todavía no ha finalizado</h2><p>La certificación requiere evaluación satisfactoria, evidencias aceptadas, clasificación económica, pagos verificados y aprobación formal de CBDB. La evaluación de Bítaca por sí sola no otorga el reconocimiento.</p><button className="outline-button" onClick={() => selectSection("Expediente")}>Revisar expediente <IconArrowRight size={15} /></button></div>
            <div className="renewal-info"><IconClock size={18} /><span>La vigencia prevista es de tres años desde el otorgamiento formal. El pago anual de mantenimiento no renueva por sí solo esa vigencia.</span></div>
            <div className="payment-steps"><div><span>01</span><strong>Evaluación</strong><small>Pendiente de completar</small></div><div><span>02</span><strong>Aprobación CBDB</strong><small>No otorgada</small></div><div><span>03</span><strong>Vigencia</strong><small>Comienza tras la aprobación formal</small></div></div>
          </>}

          {activeSection === "Perfil institucional" && <>
            <div className="empty-panel profile-empty"><div className="empty-icon"><IconBuilding size={23} /></div><span className="eyebrow">DIRECTORIO PÚBLICO</span><h2>Perfil aún no publicado</h2><p>La organización de ejemplo no aparece en ningún directorio. CBDB tendría que aprobar la publicación después de cumplir las condiciones del reconocimiento.</p><span className="locked-tag"><IconLock size={13} /> Publicación bloqueada</span></div>
            <div className="dossier-summary"><div><span className="eyebrow">NOMBRE VISIBLE</span><strong>Empresa de ejemplo</strong></div><div><span className="eyebrow">ESTADO DE PUBLICACIÓN</span><strong>No publicado</strong></div><div><span className="eyebrow">EDICIÓN</span><strong>No disponible en esta demo</strong></div></div>
          </>}

          <div className="footer-note">Demostración navegable <span>·</span> Datos de ejemplo; no consulta ni guarda información real.</div>
        </div>
      </main>
      {mobileOpen && <button className="mobile-backdrop" aria-label="Cerrar menú" onClick={() => setMobileOpen(false)} />}
    </div>
  );
}
