export function meta() {
  return [
    { title: "Empresas certificadas · Empresa Con B de Bienestar" },
    { name: "description", content: "Consulta las organizaciones con reconocimiento Empresa Con B de Bienestar publicado." },
  ];
}

export default function CertifiedCompaniesRoute() {
  return (
    <div className="public-info-shell">
      <header className="public-info-header">
        <a className="public-info-brand" href="/sign-in"><span>B</span>Con B de Bienestar</a>
        <nav className="public-info-nav" aria-label="Información pública">
          <a href="/baremos">Costos de Aplicación y Certificación</a>
          <a href="/empresas-certificadas" aria-current="page">Empresas certificadas</a>
          <a className="public-info-cta" href="/sign-in">Ingresar al portal</a>
        </nav>
      </header>
      <main className="public-info-content">
        <span className="public-info-eyebrow">DIRECTORIO PÚBLICO</span>
        <h1>Empresas certificadas</h1>
        <p className="public-info-lead">Conoce las organizaciones cuyo reconocimiento ha sido aprobado y publicado por CBDB.</p>
        <section className="public-info-panel" aria-live="polite">
          <span className="public-info-status">Directorio en preparación</span>
          <h2>Los perfiles autorizados aparecerán aquí</h2>
          <p>Solo se publicarán empresas con certificación formalmente aprobada y perfil autorizado. La información privada del expediente no forma parte del directorio.</p>
        </section>
      </main>
    </div>
  );
}
