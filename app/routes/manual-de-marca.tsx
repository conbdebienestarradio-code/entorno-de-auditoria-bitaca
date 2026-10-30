import { useActionQuery } from "@agent-native/core/client/hooks";

export function meta() {
  return [
    { title: "Manual de Marca · Empresa Con B de Bienestar" },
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
          <a href="/manual-de-marca" aria-current="page">Manual de Marca</a>
          <a className="public-info-cta" href="/sign-in">Ingresar al Portal</a>
        </nav>
      </header>
      <main className="public-info-content">
        <span className="public-info-eyebrow">IDENTIDAD Y RECONOCIMIENTO</span>
        <h1>Manual de Marca</h1>
        <p className="public-info-lead">Lineamientos para el uso correcto del sello de certificación Empresa Con B de Bienestar.</p>
        {isLoading ? <section className="public-info-panel"><p>Consultando la versión publicada…</p></section> : error ? <section className="public-info-panel" role="alert"><h2>No se pudo consultar el manual</h2><p>Intenta nuevamente más tarde.</p></section> : data?.manual ? <section className="public-info-panel" aria-live="polite"><span className="public-info-status">Versión oficial publicada</span><h2>Manual de uso del sello</h2><p>Consulta los lineamientos aprobados para utilizar el sello de certificación Empresa Con B de Bienestar.</p><p>{data.manual.fileName}</p><a className="public-info-cta" href="/api/certification-manual" target="_blank" rel="noreferrer">Abrir manual PDF</a></section> : <section className="public-info-panel" aria-live="polite"><span className="public-info-status">Manual en preparación</span><h2>Los lineamientos oficiales estarán disponibles aquí</h2><p>CBDB publicará en este espacio las reglas aprobadas para utilizar el sello de certificación. Hasta entonces, no se deben asumir permisos, formatos o condiciones de uso.</p></section>}
      </main>
    </div>
  );
}
