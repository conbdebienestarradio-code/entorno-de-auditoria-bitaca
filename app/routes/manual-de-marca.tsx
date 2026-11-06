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
    guidance: "Ubica el sello en un área visible del frente o lateral, con una medida mínima sugerida de 30 mm y contraste suficiente.",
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

const manualCertificationSealSamples = manualCertificationSeals.flatMap((seal) => [
  { name: seal.name, variant: "Versión negra · fondos claros", src: seal.black, tone: "light" },
  { name: seal.name, variant: "Versión blanca · fondos oscuros", src: seal.white, tone: "dark" },
]);

function ManualCertificationSealSamples() {
  return (
    <div className="manual-seal-samples">
      <div className="manual-seal-samples-heading">
        <span className="manual-application-kicker">SELLOS OFICIALES</span>
        <h3>Versiones aprobadas</h3>
        <p>Elige la versión según la categoría certificada y el contraste del fondo.</p>
      </div>
      <div className="manual-seal-samples-grid">
        {manualCertificationSealSamples.map((seal) => (
          <figure className="manual-seal-sample" key={seal.src}>
            <div className={`manual-seal-sample-art${seal.tone === "dark" ? " is-dark" : ""}`}>
              <img src={seal.src} alt={`${seal.name}, ${seal.variant}`} loading="lazy" />
            </div>
            <figcaption><strong>{seal.name}</strong><span>{seal.variant}</span></figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}

function ManualPieceMockup({ variant, seal }: { variant: string; seal: (typeof manualCertificationSeals)[number] }) {
  const sealSrc = variant === "pop" || variant === "textile" ? seal.white : seal.black;
  const sealImage = <img className="manual-seal-image" src={sealSrc} alt={`Sello oficial ${seal.name}`} />;

  if (variant === "print") {
    return <div className="manual-mockup-paper"><span className="manual-mockup-brand">MARCA DE LA EMPRESA</span><span className="manual-mockup-lines"><i /><i /><i /><i /></span><span className="manual-seal-placement">{sealImage}</span></div>;
  }
  if (variant === "packaging") {
    return <div className="manual-mockup-package"><span className="manual-mockup-brand">PRODUCTO</span><span className="manual-mockup-lines"><i /><i /><i /></span><span className="manual-seal-placement">{sealImage}</span></div>;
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

type ManualVisualCard = { title: string; paragraphs: string[] };

function isManualContentHeading(paragraph: string) {
  const isUppercase = paragraph === paragraph.toLocaleUpperCase("es") && /[A-ZÁÉÍÓÚÜÑ]/.test(paragraph);
  const isQuestion = paragraph.startsWith("¿") && paragraph.endsWith("?");
  return paragraph.length <= 96 && isUppercase && (isQuestion || !/[.!?]$/.test(paragraph));
}

function getManualVisualContent(body: string) {
  const paragraphs = body.split(/\n\s*\n/).filter((paragraph) => paragraph.trim() && !/^CBDB-MUS-001 · Versión .* · Página \d+$/.test(paragraph));
  const cards: ManualVisualCard[] = [];
  const introduction: string[] = [];
  let currentCard: ManualVisualCard | undefined;

  for (const paragraph of paragraphs) {
    if (isManualContentHeading(paragraph)) {
      currentCard = { title: paragraph, paragraphs: [] };
      cards.push(currentCard);
      continue;
    }

    if (currentCard) {
      currentCard.paragraphs.push(paragraph);
      continue;
    }

    const field = paragraph.match(/^([^:]{2,48}):\s*(.+)$/);
    if (field) {
      cards.push({ title: field[1], paragraphs: [field[2]] });
    } else {
      introduction.push(paragraph);
    }
  }

  if (!cards.length && introduction.length) {
    const [lead, ...remaining] = introduction;
    introduction.splice(0, introduction.length, lead);
    remaining.forEach((paragraph, index) => cards.push({ title: `Criterio ${String(index + 1).padStart(2, "0")}`, paragraphs: [paragraph] }));
    if (!cards.length) {
      cards.push({ title: "Punto clave", paragraphs: [introduction[0]] });
      introduction.length = 0;
    }
  }

  return { introduction, cards };
}

function ManualSectionVisualSummary({ section }: { section: { id: string; body: string } }) {
  const { introduction, cards } = getManualVisualContent(section.body);
  const isChecklist = section.id === "lista-verificacion";
  const isProhibited = section.id.startsWith("usos-prohibidos");

  return (
    <div className={`manual-summary manual-summary--${section.id}`}>
      {section.id === "especificaciones-tecnicas" && (
        <div className="manual-summary-metrics" aria-label="Medidas mínimas sugeridas">
          <div><span>Impresión</span><strong>30 <small>mm</small></strong><small>Mínimo sugerido</small></div>
          <div><span>Medios digitales</span><strong>160 <small>px</small></strong><small>Mínimo sugerido</small></div>
        </div>
      )}
      {introduction.length > 0 && <div className="manual-summary-intro">{introduction.map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div>}
      <div className="manual-summary-grid">
        {cards.map((card, index) => (
          <article className="manual-summary-card" key={`${card.title}-${index}`}>
            <span className="manual-summary-card-index" aria-hidden="true">{isChecklist ? "✓" : isProhibited ? "×" : String(index + 1).padStart(2, "0")}</span>
            <div><h3>{card.title}</h3>{card.paragraphs.map((paragraph, paragraphIndex) => <p key={paragraphIndex}>{paragraph}</p>)}</div>
          </article>
        ))}
      </div>
    </div>
  );
}

function ManualApplicationExample({ sectionId }: { sectionId: string }) {
  const example = manualApplicationExamples[sectionId];
  const mockup = manualApplicationMockups[sectionId];
  if (!example) return null;

  return (
    <aside className="manual-application-example" aria-label={`Aplicación: ${example.title}`}>
      <div className="manual-application-copy">
        <span className="manual-application-kicker">APLICACIÓN EN PIEZAS</span>
        <h3>{example.title}</h3>
        <p>{example.guidance}</p>
      </div>
      {mockup ? (
        <figure className="manual-application-gallery">
          <figcaption><span>{mockup.title}</span><small>{mockup.caption}</small></figcaption>
          <img src={mockup.src} alt={mockup.alt} loading="lazy" />
        </figure>
      ) : (
        <div className="manual-application-cases">
          {manualCertificationSeals.map((seal) => (
            <figure className="manual-application-case" key={seal.name}>
              <figcaption>{seal.name}</figcaption>
              <div className={`manual-application-scene manual-application-scene--${example.variant}`}>
                <ManualPieceMockup variant={example.variant} seal={seal} />
              </div>
            </figure>
          ))}
        </div>
      )}
    </aside>
  );
}

export default function BrandManualRoute() {
  const { data } = useActionQuery("get-published-certification-manual", {});
  const manual = data?.manual && data.manual.sections.length >= certificationManualSharedContent.sections.length
    ? data.manual
    : { ...certificationManualSharedContent, publishedAt: null, fileName: null };
  const prohibitedContinuation = manual.sections.find((section) => section.id === "usos-prohibidos-continuacion");
  const sections = manual.sections
    .filter((section) => section.id !== "usos-prohibidos-continuacion")
    .map((section) => {
    if (section.id === "usos-prohibidos" && prohibitedContinuation) {
      const mainBody = section.body.replace(/\n\nCBDB-MUS-001 · Versión .* · Página \d+$/, "");
      const continuationBody = prohibitedContinuation.body
        .replace(/^Reglas adicionales que no se deben aplicar al sello de certificación\.\n\n/, "")
        .replace(/\n\nCBDB-MUS-001 · Versión .* · Página \d+$/, "");
      return {
        ...section,
        body: `${mainBody}\n\n${continuationBody}\n\nCBDB-MUS-001 · Versión 1.0 · Primera versión oficial · Páginas 13 y 14`,
      };
    }
    if (section.id === "portada") return { ...section, title: "Identificación del documento" };
    if (section.id === "indice-presentacion") {
      return {
        ...section,
        title: "Presentación y objetivos",
        body: section.body.replace(/^ÍNDICE\s*\n[\s\S]*?1\. PRESENTACIÓN\s*\n+/i, ""),
      };
    }
    if (section.id === "especificaciones-tecnicas") {
      return {
        ...section,
        body: section.body.replace(/Pruebas sugeridas de impresión:[^\n]*\n\nPruebas sugeridas en pantalla:[^\n]*\n\nNo presentar estos valores como mínimos ya aprobados\. La menor medida aceptable será aquella en la que todos los elementos y textos mantengan legibilidad\./, "Medidas mínimas sugeridas: 30 mm de ancho para impresión y 160 px de ancho para medios digitales.\n\nConfirmar la legibilidad de todos los elementos y textos del sello en el soporte y proceso final. Las medidas definitivas quedan sujetas a validación institucional."),
      };
    }
    if (section.id === "convivencia-marca") {
      return {
        ...section,
        body: section.body.replace("nunca al mismo tamaño que el logotipo principal", "nunca debe ser más grande que el logotipo principal"),
      };
    }
    return section;
  });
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
          {sections.length > 0 && <nav className="manual-table-of-contents" aria-label="Contenido del manual"><h2>Contenido</h2><ol>{sections.map((section, index) => <li key={section.id}><a href={`#${section.id}`}>{index + 1}. {section.title}</a></li>)}</ol></nav>}
          <div className="manual-public-sections">{sections.map((section, index) => <section id={section.id} className="manual-public-section" key={section.id}><header className="manual-public-section-heading"><span className="manual-public-section-number">{String(index + 1).padStart(2, "0")}</span><div><span className="manual-public-section-kicker">MANUAL DE USO · {manual.code}</span><h2>{section.title}</h2></div><span className="manual-public-section-version">{manual.version}</span></header>{section.id === "versiones-integridad-grafica" && <ManualCertificationSealSamples />}<ManualApplicationExample sectionId={section.id} /><ManualSectionVisualSummary section={section} /><details className="manual-full-text"><summary>Leer el contenido oficial completo</summary><ManualSectionBody body={section.body} /></details></section>)}</div>
          {manual.publishedAt && <small className="manual-public-updated">Publicado {new Date(manual.publishedAt).toLocaleDateString("es")}</small>}
        </>
      </main>
    </div>
  );
}
