import { useActionQuery } from "@agent-native/core/client/hooks";

export function meta() {
  return [
    { title: "Manual de Uso del Sello de Certificación · Empresa Con B de Bienestar" },
    { name: "description", content: "Lineamientos oficiales para el uso del sello de certificación Empresa Con B de Bienestar." },
  ];
}

export default function BrandManualRoute() {
  const { data, isLoading, error } = useActionQuery("get-published-certification-manual", {});
  return (
    <div className="public-info-shell">
      <header className="public-info-header">
        <a className="public-info-brand" href="/"><span>B</span>Con B de Bienestar</a>
        <nav className="public-info-nav" aria-label="Información pública">
          <a href="/">Inicio</a>
          <a href="/baremos">Costos de Aplicación y Certificación</a>
          <a href="/empresas-certificadas">Empresas certificadas</a>
          <a href="/manual-de-marca" aria-current="page">Manual de Uso del Sello</a>
          <a className="public-info-cta" href="/sign-in">Ingresar al Portal</a>
        </nav>
      </header>
      <main className="public-info-content">
        <span className="public-info-eyebrow">IDENTIDAD Y RECONOCIMIENTO</span>
        <h1>Manual de Uso del Sello de Certificación</h1>
        <p className="public-info-lead">Guía de identidad y aplicación de la Certificación Empresa Con B de Bienestar.</p>
        {isLoading ? <section className="public-info-panel"><p>Consultando la versión publicada…</p></section> : error ? <section className="public-info-panel" role="alert"><h2>No se pudo consultar el manual</h2><p>Intenta nuevamente más tarde.</p></section> : data?.manual ? <>
          <section className="public-info-panel manual-public-intro" aria-live="polite"><span className="public-info-status">{data.manual.status} · Versión {data.manual.version}</span><h2>{data.manual.title}</h2><p>Documento institucional · Código {data.manual.code}</p>{data.manual.fileName && <a className="public-info-cta" href="/api/certification-manual" target="_blank" rel="noreferrer">Descargar PDF de referencia</a>}</section>
          {data.manual.sections.length > 0 && <nav className="manual-table-of-contents" aria-label="Contenido del manual"><h2>Contenido</h2><ol>{data.manual.sections.map((section, index) => <li key={section.id}><a href={`#${section.id}`}>{index + 1}. {section.title}</a></li>)}</ol></nav>}
          <div className="manual-public-sections">{data.manual.sections.map((section, index) => <section id={section.id} className="manual-public-section" key={section.id}><span className="public-info-eyebrow">SECCIÓN {String(index + 1).padStart(2, "0")}</span><h2>{section.title}</h2>{section.body.split(/\n\s*\n/).filter((paragraph) => paragraph.trim()).map((paragraph, paragraphIndex) => <p key={paragraphIndex}>{paragraph}</p>)}</section>)}</div>
          {data.manual.publishedAt && <small className="manual-public-updated">Publicado {new Date(data.manual.publishedAt).toLocaleDateString("es")}</small>}
        </> : <section className="public-info-panel" aria-live="polite"><span className="public-info-status">Manual en preparación</span><h2>Los lineamientos oficiales estarán disponibles aquí</h2><p>La página se actualizará cuando Administración guarde y publique las secciones aprobadas del manual.</p></section>}
      </main>
    </div>
  );
}
