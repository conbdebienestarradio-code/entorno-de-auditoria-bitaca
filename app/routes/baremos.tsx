export function meta() {
  return [
    { title: "Costos de Aplicación y Certificación · Empresa Con B de Bienestar" },
    { name: "description", content: "Consulta los costos oficiales de aplicación y certificación publicados por Empresa Con B de Bienestar." },
  ];
}

export default function PublishedTariffsRoute() {
  return (
    <div className="public-info-shell">
      <header className="public-info-header">
        <a className="public-info-brand" href="/"><span>B</span>Con B de Bienestar</a>
        <nav className="public-info-nav" aria-label="Información pública">
          <a href="/">Inicio</a>
          <a href="/baremos" aria-current="page">Costos de Aplicación y Certificación</a>
          <a href="/empresas-certificadas">Empresas certificadas</a>
          <a href="/manual-de-marca">Manual de Marca</a>
          <a className="public-info-cta" href="/sign-in">Ingresar al portal</a>
        </nav>
      </header>
      <main className="public-info-content">
        <span className="public-info-eyebrow">INFORMACIÓN PÚBLICA</span>
        <h1>Costos de Aplicación y Certificación</h1>
        <p className="public-info-lead">Consulta los importes oficiales vigentes para la aplicación y certificación.</p>
        <section className="public-info-panel" aria-live="polite">
          <span className="public-info-status">Aún no hay una versión oficial publicada</span>
          <h2>Los costos oficiales aparecerán aquí</h2>
          <p>Esta página solo mostrará versiones que CBDB haya aprobado y publicado. Los borradores de configuración no son visibles públicamente.</p>
        </section>
        <p className="public-info-note">El importe aplicable se determinará según el tramo de ingresos anuales aprobado por CBDB.</p>
      </main>
    </div>
  );
}
