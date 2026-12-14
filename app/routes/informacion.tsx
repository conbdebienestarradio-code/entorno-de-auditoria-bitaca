export function meta() {
  return [
    { title: "Con B de Bienestar · Portal de certificación" },
    { name: "description", content: "Consulta los costos, el directorio de empresas certificadas y el Manual de Uso del Sello de Certificación de Con B de Bienestar." },
  ];
}

export default function PublicLandingRoute() {
  return (
    <div className="public-info-shell public-landing-shell">
      <header className="public-info-header">
        <a className="public-info-brand" href="/informacion"><span>B</span>Con B de Bienestar</a>
        <nav className="public-info-nav" aria-label="Navegación pública">
          <a href="/baremos">Costos de Aplicación y Certificación</a>
          <a href="/empresas-certificadas">Empresas certificadas</a>
          <a href="/manual-de-marca">Manual de Uso del Sello</a>
          <a className="public-info-cta" href="/sign-in">Ingresar al Portal</a>
        </nav>
      </header>
      <main className="public-landing-content">
        <section className="public-landing-hero">
          <span className="public-info-eyebrow">RECONOCIMIENTO EMPRESARIAL</span>
          <h1>El bienestar también transforma la manera de hacer empresa.</h1>
          <p>Encuentra la información pública del reconocimiento Empresa Con B de Bienestar o ingresa a tu espacio privado para continuar con tu proceso.</p>
          <div className="public-landing-actions">
            <a className="public-landing-primary" href="/sign-in">Ingresar al Portal</a>
            <a className="public-landing-secondary" href="/registro">Crear cuenta</a>
          </div>
        </section>
        <section className="public-landing-links" aria-label="Información pública">
          <a className="public-landing-card" href="/baremos">
            <span className="public-landing-card-kicker">APLICACIÓN Y CERTIFICACIÓN</span>
            <strong>Costos de Aplicación y Certificación</strong>
            <span className="public-landing-card-action">Consultar costos <span aria-hidden="true">→</span></span>
          </a>
          <a className="public-landing-card" href="/empresas-certificadas">
            <span className="public-landing-card-kicker">DIRECTORIO PÚBLICO</span>
            <strong>Empresas Certificadas</strong>
            <span className="public-landing-card-action">Explorar directorio <span aria-hidden="true">→</span></span>
          </a>
          <a className="public-landing-card" href="/manual-de-marca">
            <span className="public-landing-card-kicker">IDENTIDAD Y RECONOCIMIENTO</span>
            <strong>Manual de Uso del Sello de Certificación</strong>
            <span className="public-landing-card-action">Consultar uso del sello <span aria-hidden="true">→</span></span>
          </a>
        </section>
      </main>
      <footer className="public-landing-footer">Con B de Bienestar <span>·</span> Información oficial del programa de certificación</footer>
    </div>
  );
}
