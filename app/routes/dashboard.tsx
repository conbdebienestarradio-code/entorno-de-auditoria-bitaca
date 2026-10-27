import { useState } from "react";
import { IconArrowRight, IconBuilding, IconChevronRight, IconClock, IconCreditCard, IconFileCheck, IconFileText, IconLock, IconMenu2, IconShieldCheck, IconX } from "@tabler/icons-react";

const sections = ["Inicio", "Expediente", "Pagos", "Certificación", "Perfil institucional"] as const;
const requirements = [
  { area: "Gobernanza", code: "GOB-01", title: "Política de bienestar organizacional" },
  { area: "Trabajadores", code: "TRA-01", title: "Programa de salud y bienestar" },
  { area: "Comunidad", code: "COM-01", title: "Iniciativas de impacto comunitario" },
  { area: "Medio Ambiente", code: "AMB-01", title: "Gestión de impactos ambientales" },
];

export function meta() {
  return [{ title: "Demostración · Empresa Con B de Bienestar" }];
}

export default function DashboardRoute() {
  const [activeSection, setActiveSection] = useState<(typeof sections)[number]>("Inicio");
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="portal-shell">
      <aside className={`portal-sidebar ${mobileOpen ? "is-open" : ""}`}>
        <div className="brand-lockup"><div className="brand-mark">B</div><div><div className="brand-name">Con B de Bienestar</div><div className="brand-caption">Portal de certificación</div></div><button className="icon-button sidebar-close" aria-label="Cerrar menú" onClick={() => setMobileOpen(false)}><IconX size={18} /></button></div>
        <div className="workspace-label">VISTA DE EJEMPLO</div>
        <div className="org-switcher"><span className="org-avatar">E</span><span className="org-switcher-copy"><strong>Empresa de ejemplo</strong><small>Expediente demostrativo</small></span><IconChevronRight size={15} /></div>
        <div className="nav-section-label">PORTAL</div>
        <nav className="side-nav" aria-label="Navegación de demostración">
          {sections.map((section, index) => {
            const Icon = [IconBuilding, IconFileText, IconCreditCard, IconShieldCheck, IconBuilding][index];
            return <button key={section} className={`nav-item ${activeSection === section ? "active" : ""}`} onClick={() => { setActiveSection(section); setMobileOpen(false); }}><Icon size={19} stroke={1.7} /><span>{section}</span>{section === "Expediente" && <span className="nav-badge">67</span>}</button>;
          })}
        </nav>
        <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><IconLock size={18} /></div><strong>Demostración segura</strong><p>Esta vista usa información ficticia. No muestra expedientes reales.</p></div></div>
      </aside>

      <main className="portal-main">
        <header className="topbar"><button className="icon-button mobile-menu" aria-label="Abrir menú" onClick={() => setMobileOpen(true)}><IconMenu2 size={20} /></button><div className="breadcrumbs"><span>Demostración</span><IconChevronRight size={15} /><strong>{activeSection}</strong></div><div className="topbar-actions"><span className="updated-pill">DATOS FICTICIOS</span><a className="topbar-account" href="/sign-in">Ir al acceso</a></div></header>
        <div className="page-content">
          <div className="welcome-row"><div><div className="eyebrow">VISTA DE DEMOSTRACIÓN</div><h1>{activeSection === "Inicio" ? "Bienvenida a tu espacio" : activeSection}<span className="title-period">.</span></h1><p className="page-intro">Así se vería el portal de gestión de Empresa Con B de Bienestar.</p></div><div className="updated-pill"><span className="live-dot" /> Sin datos reales</div></div>

          {activeSection === "Inicio" && <>
            <section className="status-banner"><div className="status-icon"><IconClock size={21} /></div><div className="status-copy"><div className="status-heading">Expediente en preparación <span className="status-tag">Borrador</span></div><p>El reconocimiento aún no ha sido otorgado. La decisión corresponde al proceso de evaluación de CBDB.</p></div><button className="text-action" onClick={() => setActiveSection("Expediente")}>Ver expediente <IconArrowRight size={16} /></button></section>
            <div className="metrics-grid"><article className="metric-card"><span className="metric-icon metric-green"><IconFileText size={19} /></span><span className="metric-label">REQUISITOS EN CATÁLOGO</span><strong>67</strong><small>En 5 áreas de impacto</small></article><article className="metric-card"><span className="metric-icon metric-amber"><IconFileCheck size={19} /></span><span className="metric-label">EVIDENCIAS ENVIADAS</span><strong>0</strong><small>Comienza desde tu expediente</small></article><article className="metric-card"><span className="metric-icon metric-blue"><IconCreditCard size={19} /></span><span className="metric-label">PAGO DE APLICACIÓN</span><strong className="metric-state">No habilitado</strong><small>Verificación manual por CBDB</small></article><article className="metric-card"><span className="metric-icon metric-violet"><IconShieldCheck size={19} /></span><span className="metric-label">RECONOCIMIENTO</span><strong className="metric-state">No otorgado</strong><small>Requiere evaluación y aprobación</small></article></div>
            <section className="content-grid"><div className="panel requirements-panel"><div className="panel-heading"><div><div className="eyebrow">PREPARA TU EXPEDIENTE</div><h2>Requisitos de evidencia</h2><p>Consulta la documentación solicitada por cada área.</p></div><button className="outline-button" onClick={() => setActiveSection("Expediente")}>Ver expediente <IconArrowRight size={15} /></button></div><div className="checklist-preview">{requirements.slice(0, 3).map((item) => <div className="preview-row" key={item.code}><div className="file-icon"><IconFileText size={17} /></div><div className="preview-copy"><strong>{item.title}</strong><small>{item.area} · {item.code}</small></div><span className="pending-state">Pendiente</span></div>)}</div><button className="panel-footer-link" onClick={() => setActiveSection("Expediente")}>Explorar catálogo completo <IconArrowRight size={15} /></button></div><div className="right-column"><div className="panel next-panel"><div className="eyebrow">SIGUIENTE PASO</div><div className="next-icon"><IconFileText size={20} /></div><h2>Conoce tus requisitos</h2><p>Revisa el catálogo y reúne tus documentos antes de iniciar la aplicación.</p><button className="primary-button small" onClick={() => setActiveSection("Expediente")}>Ir al expediente <IconArrowRight size={16} /></button></div><div className="privacy-note"><IconLock size={17} /><p><strong>Documentos confidenciales</strong><br />Las evidencias no se publican en el directorio.</p></div></div></section>
          </>}

          {activeSection === "Expediente" && <><div className="dossier-summary"><div><span className="eyebrow">ORGANIZACIÓN</span><strong>Empresa de ejemplo</strong></div><div><span className="eyebrow">ESTADO</span><strong className="neutral-status"><IconClock size={16} /> Borrador</strong></div><div><span className="eyebrow">EVIDENCIAS</span><strong>0 enviadas <span className="muted">de 67 requisitos</span></strong></div></div><div className="catalog-list">{requirements.map((item) => <details key={item.code} className="requirement-card"><summary><div className="area-badge">{item.area}</div><div className="requirement-main"><strong>{item.title}</strong><span>{item.code} · Obligatorio</span></div><span className="requirement-pending"><span />Pendiente de carga</span></summary><div className="requirement-details"><p>Consulta las instrucciones y prepara la evidencia correspondiente para la revisión.</p><div className="upload-placeholder"><IconLock size={16} /><div><strong>Carga privada de documentos</strong><p>La recepción de archivos se habilitará al configurar el almacenamiento seguro.</p></div></div></div></details>)}</div></>}

          {activeSection === "Pagos" && <div className="payment-flow-card"><div className="payment-flow-head"><div className="metric-icon metric-amber"><IconCreditCard size={20} /></div><div><h2>Comprobante de pago</h2><p>La verificación la realiza manualmente el personal autorizado de CBDB.</p></div></div><div className="human-review-note"><IconLock size={17} /><p><strong>Enviar un comprobante no confirma el pago.</strong><br />El estado cambiaría cuando CBDB complete la verificación.</p></div><div className="storage-blocker"><IconFileCheck size={19} /><div><strong>Recepción aún no disponible en esta demostración</strong><p>Los comprobantes solo se aceptarán cuando esté listo el almacenamiento privado y el correo institucional.</p></div></div></div>}

          {activeSection === "Certificación" && <><div className="empty-panel certification-empty"><div className="cert-seal"><IconShieldCheck size={27} /></div><span className="eyebrow">RECONOCIMIENTO AÚN NO OTORGADO</span><h2>El proceso todavía no ha finalizado</h2><p>La certificación requiere evaluación, evidencias aceptadas y aprobación formal de CBDB. La evaluación de Bítaca por sí sola no otorga el reconocimiento.</p></div><div className="renewal-info"><IconClock size={18} /><span>La vigencia será de tres años desde el otorgamiento formal.</span></div></>}

          {activeSection === "Perfil institucional" && <div className="empty-panel profile-empty"><div className="empty-icon"><IconBuilding size={23} /></div><h2>Perfil institucional aún no habilitado</h2><p>La publicación pública se habilita únicamente después de la autorización de CBDB.</p></div>}
          <div className="footer-note">Demostración de interfaz <span>·</span> Los datos mostrados son ficticios y no se guardan.</div>
        </div>
      </main>
      {mobileOpen && <button className="mobile-backdrop" aria-label="Cerrar menú" onClick={() => setMobileOpen(false)} />}
    </div>
  );
}
