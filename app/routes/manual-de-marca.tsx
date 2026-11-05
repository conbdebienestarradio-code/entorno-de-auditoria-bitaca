import { useActionQuery } from "@agent-native/core/client/hooks";
import { certificationManualSharedContent } from "@/lib/certification-manual-shared-content";

export function meta() {
  return [
    { title: "Manual de Uso del Sello de Certificación · Empresa Con B de Bienestar" },
    { name: "description", content: "Lineamientos oficiales para el uso del sello de certificación Empresa Con B de Bienestar." },
  ];
}

const manualApplicationExamples: Record<string, { title: string; guidance: string; variant: string }> = {
  "materiales-impresos": {
    title: "Papelería e informes",
    guidance: "Ubica el sello en la esquina inferior derecha, en negro sobre fondo claro.",
    variant: "print",
  },
  "material-pop-promocional": {
    title: "Stand y material POP",
    guidance: "Colócalo en el panel frontal, centrado o en la esquina superior derecha, sobre fondo sólido.",
    variant: "pop",
  },
  "productos-empaques-etiquetas": {
    title: "Empaque y etiqueta",
    guidance: "Referencia de prueba: 25 mm de ancho, uno de los tamaños sugeridos en el manual. Validar legibilidad sobre el empaque real; no es un mínimo aprobado.",
    variant: "packaging",
  },
  "uniformes-textiles": {
    title: "Uniforme y textil",
    guidance: "Ubícalo en el pecho izquierdo y valida legibilidad con una prueba del proceso de producción.",
    variant: "textile",
  },
  "medios-digitales": {
    title: "Sitio web y medios digitales",
    guidance: "En el sitio web, úsalo en el pie de página, alineado a la derecha sobre fondo sólido.",
    variant: "digital",
  },
};

const manualApplicationMockups: Record<string, { title: string; caption: string; src: string; alt: string }> = {
  "material-pop-promocional": {
    title: "Aplicaciones promocionales",
    caption: "Polo, gorra, bolso, taza, libreta y banner",
    src: "/manual-promotional-mockups.webp",
    alt: "Mockups del sello de certificación aplicado a ropa y artículos promocionales",
  },
  "uniformes-textiles": {
    title: "Ubicaciones en uniforme",
    caption: "Vistas frontal, lateral y posterior",
    src: "/manual-uniform-mockup.webp",
    alt: "Vistas frontal, lateral y posterior de un uniforme con el sello de certificación",
  },
};

const manualCertificationSeals = [
  {
    name: "Empresa Con B de Bienestar certificada",
    black: "/certification-seal-company-black.webp",
    white: "/certification-seal-company-white.webp",
  },
  {
    name: "Emprendimiento Con B de Bienestar certificado",
    black: "/certification-seal-entrepreneurship-black.webp",
    white: "/certification-seal-entrepreneurship-white.webp",
  },
];

function ManualPieceMockup({ variant, seal }: { variant: string; seal: (typeof manualCertificationSeals)[number] }) {
  const sealSrc = variant === "pop" || variant === "textile" ? seal.white : seal.black;
  const sealAlt = `Sello oficial ${seal.name}`;
  const sealImage = <img className="manual-seal-image" src={sealSrc} alt={sealAlt} />;

  if (variant === "print") {
    return <div className="manual-mockup-paper"><span className="manual-mockup-brand">MARCA DE LA EMPRESA</span><span className="manual-mockup-lines"><i /><i /><i /><i /></span><span className="manual-seal-placement">{sealImage}</span></div>;
  }
  if (variant === "pop") {
    return <div className="manual-mockup-pop-panel"><span className="manual-mockup-brand">STAND · FERIA</span><strong>COMPROMISO<br />CON EL BIENESTAR</strong><span className="manual-seal-placement">{sealImage}</span></div>;
  }
  if (variant === "packaging") {
    return <div className="manual-mockup-package"><span className="manual-mockup-brand">PRODUCTO</span><span className="manual-mockup-lines"><i /><i /><i /></span><span className="manual-seal-placement">{sealImage}</span></div>;
  }
  if (variant === "textile") {
    return <div className="manual-mockup-shirt-wrap"><div className="manual-mockup-shirt"><span className="manual-seal-placement">{sealImage}</span></div></div>;
  }
  return <div className="manual-mockup-browser"><span className="manual-mockup-browser-bar"><i /><i /><i /></span><span className="manual-mockup-brand">SITIO WEB</span><span className="manual-mockup-digital-content"><i /><i /><i /></span><span className="manual-mockup-footer"><span>Contacto · Nosotros</span><span className="manual-seal-placement">{sealImage}</span></span></div>;
}

function ManualSectionBody({ body }: { body: string }) {
  const paragraphs = body.split(/\n\s*\n/).filter((paragraph) => paragraph.trim());

  return (
    <div className="manual-section-body">
      {paragraphs.map((paragraph, index) => {
        const isSubheading = paragraph.length <= 64 && paragraph === paragraph.toLocaleUpperCase("es") && /[A-ZÁÉÍÓÚÜÑ]/.test(paragraph) && !/[.!?]$/.test(paragraph);
        return isSubheading
          ? <h3 className="manual-section-subheading" key={index}>{paragraph}</h3>
          : <p key={index}>{paragraph}</p>;
      })}
    </div>
  );
}

function ManualApplicationExample({ sectionId }: { sectionId: string }) {
  const example = manualApplicationExamples[sectionId];
  if (!example) return null;
  const mockup = manualApplicationMockups[sectionId];

  return (
    <aside className="manual-application-example" aria-label={`Ejemplos visuales: ${example.title}`}>
      <div className="manual-application-copy">
        <span className="manual-application-kicker">APLICACIÓN EN PIEZAS</span>
        <h3>{example.title}</h3>
        <p>{example.guidance}</p>
        <p className="manual-application-note">Ejemplos orientativos. Usar cada sello oficial sin modificar su forma, proporción ni color.</p>
      </div>
      <div className="manual-application-cases">
        {manualCertificationSeals.map((seal) => (
          <figure className="manual-application-case" key={seal.name}>
            <figcaption>{seal.name}</figcaption>
            <div className={`manual-application-scene manual-application-scene--${example.variant}`}>
              <span className="manual-application-marker">UBICACIÓN DEL SELLO</span>
              <ManualPieceMockup variant={example.variant} seal={seal} />
            </div>
          </figure>
        ))}
      </div>
      {mockup && (
        <figure className="manual-application-gallery">
          <figcaption><span>{mockup.title}</span><small>{mockup.caption}</small></figcaption>
          <img src={mockup.src} alt={mockup.alt} loading="lazy" />
        </figure>
      )}
    </aside>
  );
}

export default function BrandManualRoute() {
  const { data } = useActionQuery("get-published-certification-manual", {});
  const manual = data?.manual && data.manual.sections.length >= certificationManualSharedContent.sections.length
    ? data.manual
    : { ...certificationManualSharedContent, publishedAt: null, fileName: null };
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
        <>
          <section className="public-info-panel manual-public-intro"><span className="public-info-status">{manual.status} · Versión {manual.version}</span><h2>{manual.title}</h2><p>Documento institucional · Código {manual.code}</p>{manual.fileName && <a className="public-info-cta" href="/api/certification-manual" target="_blank" rel="noreferrer">Descargar PDF de referencia</a>}</section>
          {manual.sections.length > 0 && <nav className="manual-table-of-contents" aria-label="Contenido del manual"><h2>Contenido</h2><ol>{manual.sections.map((section, index) => <li key={section.id}><a href={`#${section.id}`}>{index + 1}. {section.title}</a></li>)}</ol></nav>}
          <div className="manual-public-sections">{manual.sections.map((section, index) => <section id={section.id} className="manual-public-section" key={section.id}><header className="manual-public-section-heading"><span className="manual-public-section-number">{String(index + 1).padStart(2, "0")}</span><div><span className="manual-public-section-kicker">MANUAL DE USO · {manual.code}</span><h2>{section.title}</h2></div><span className="manual-public-section-version">{manual.version}</span></header><ManualApplicationExample sectionId={section.id} /><ManualSectionBody body={section.body} /></section>)}</div>
          {manual.publishedAt && <small className="manual-public-updated">Publicado {new Date(manual.publishedAt).toLocaleDateString("es")}</small>}
        </>
      </main>
    </div>
  );
}
