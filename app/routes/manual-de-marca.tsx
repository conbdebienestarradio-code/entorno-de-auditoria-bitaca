import { certificationManualSharedContent } from "@/lib/certification-manual-shared-content";
import { IconArrowRight, IconLock } from "@tabler/icons-react";

export function meta() {
  return [
    { title: "Manual de Uso del Sello de Certificación · Empresa Con B de Bienestar" },
    { name: "description", content: "Lineamientos oficiales para el uso del sello de certificación Empresa Con B de Bienestar." },
  ];
}

const manualApplicationExamples: Record<string, { title: string; guidance: string; variant: string }> = {
  "materiales-impresos": {
    title: "Papelería e informes",
    guidance: "Usa 30 mm de ancho cuando la jerarquía lo permita; mantén 10 mm entre el límite exterior del área de protección y los bordes inferior y derecho.",
    variant: "print",
  },
  "material-pop-promocional": {
    title: "Stand y material POP",
    guidance: "Colócalo en el panel frontal, centrado o en la esquina superior derecha, sobre fondo sólido.",
    variant: "pop",
  },
  "productos-empaques-etiquetas": {
    title: "Empaque y etiqueta",
    guidance: "Ubícalo en el frente o lateral. Usa el mínimo sugerido de 30 mm solo si lo permite la jerarquía visual; confirma el contraste y la legibilidad.",
    variant: "packaging",
  },
  "uniformes-textiles": {
    title: "Uniforme y textil",
    guidance: "Ubícalo en el pecho izquierdo; usa blanco en prendas oscuras y negro en prendas claras. Valida el tamaño con una prueba del proceso.",
    variant: "textile",
  },
  "medios-digitales": {
    title: "Sitio web y medios digitales",
    guidance: "En el sitio web, usa un ancho visible sugerido de 160 px en el pie de página. Respeta el contraste y evita superar el logotipo principal.",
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
    name: "Empresa Con B de Bienestar",
    black: "/certification-seal-company-black-preview.webp",
    white: "/certification-seal-company-white-preview.webp",
  },
  {
    name: "Emprendimiento Con B de Bienestar",
    black: "/certification-seal-entrepreneurship-black-preview.webp",
    white: "/certification-seal-entrepreneurship-white-preview.webp",
  },
];

function ManualCertificationSealDownloads() {
  return (
    <div className="manual-seal-download-gate">
      <div className="manual-seal-download-heading">
        <span className="manual-application-kicker">DESCARGA PROTEGIDA</span>
        <h3>Sello oficial de certificación</h3>
        <p>El archivo correspondiente se habilita en el portal cuando Administración aprueba la certificación de la organización.</p>
      </div>
      <div className="manual-seal-download-types">
        {manualCertificationSeals.map((seal) => (
          <article className="manual-seal-download-type" key={seal.name}>
            <div className="manual-seal-download-type-heading"><IconLock size={17} aria-hidden="true" /><div><strong>{seal.name}</strong><span>Descarga oficial al aprobar la certificación</span></div></div>
            <div className="manual-seal-preview-row">
              {[{ src: seal.black, label: "Negro · fondo claro", tone: "light" }, { src: seal.white, label: "Blanco · fondo oscuro", tone: "dark" }].map((preview) => (
                <figure className="manual-seal-preview" key={preview.src}>
                  <div className={`manual-seal-preview-art is-${preview.tone}`}>
                    <img src={preview.src} alt={`Vista previa del sello ${seal.name}, versión ${preview.label}`} draggable={false} onContextMenu={(event) => event.preventDefault()} onDragStart={(event) => event.preventDefault()} loading="lazy" />
                  </div>
                  <figcaption>{preview.label}</figcaption>
                </figure>
              ))}
            </div>
          </article>
        ))}
      </div>
      <a className="manual-seal-download-link" href="/portal">Ir al portal <IconArrowRight size={16} aria-hidden="true" /></a>
    </div>
  );
}

function ManualPieceMockup({ variant, seal }: { variant: string; seal: (typeof manualCertificationSeals)[number] }) {
  const sealSrc = variant === "pop" || variant === "textile" ? seal.white : seal.black;
  const sealImage = <img className="manual-seal-image" src={sealSrc} alt={`Vista previa del sello ${seal.name}`} draggable={false} onContextMenu={(event) => event.preventDefault()} onDragStart={(event) => event.preventDefault()} />;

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
          <div><span>Impresión</span><strong>30 <small>mm</small></strong><small>Sugerido si lo permite la jerarquía</small></div>
          <div><span>Medios digitales</span><strong>160 <small>px</small></strong><small>Sugerido si lo permite la jerarquía</small></div>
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
        {!mockup && <p className="manual-application-note">Esquema orientativo, no a escala; valida el tamaño en el soporte final.</p>}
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
  const manual = certificationManualSharedContent;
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
    if (section.id === "control-documental") {
      return {
        ...section,
        body: section.body.replace("Fecha de entrada en vigor, aprobador y próxima revisión: pendientes de designación.", "La fecha de entrada en vigor, la persona aprobadora y la fecha de próxima revisión quedan pendientes de designación; esto no cambia el estado de la versión 1.0 como primera versión oficial."),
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
  const consistentSections = sections.map((section) => {
    let body = section.body;
    if (section.id === "versiones-integridad-grafica") {
      body = body
        .replace("Existen dos versiones oficiales monocromáticas PNG: blanca y negra.", "Cada categoría certificada cuenta con dos versiones oficiales monocromáticas PNG: blanca y negra.")
        .replace("Elegir la versión según el contraste: blanca sobre fondos oscuros y negra sobre fondos claros. Si el fondo impide una lectura clara, colocar un panel sólido detrás del sello.", "Elegir la versión según el contraste: blanca sobre fondos oscuros y negra sobre fondos claros. Si el fondo impide una lectura clara, colocar el sello sin alterarlo sobre un panel sólido independiente.")
        .replace("Sello oficial blanco · Empresa Con B de Bienestar. Archivo oficial aportado: muestra de uso, no alterar.", "Empresa Con B de Bienestar: usar la versión blanca o negra según el contraste del fondo.")
        .replace("Sello oficial negro · Emprendimiento Con B de Bienestar. Archivo oficial aportado: muestra de uso, no alterar.", "Emprendimiento Con B de Bienestar: usar la versión blanca o negra según el contraste del fondo.")
        .replace("Está prohibido cambiar colores, proporciones, composición, orientación, tipografía o elementos; aplicar degradados, sombras, transparencias o efectos; reconstruir, redibujar, separar o añadir elementos; utilizar archivos borrosos o capturas de pantalla cuando exista el original.", "Está prohibido cambiar colores, proporciones, composición, orientación, tipografía o elementos; cambiar la opacidad del sello o aplicarle sombras, brillos, degradados y otros efectos; reconstruir, redibujar, separar o añadir elementos; utilizar archivos borrosos o capturas de pantalla cuando exista el original.");
    }
    if (section.id === "especificaciones-tecnicas") {
      body = body
        .replace("Los archivos de referencia tienen estas dimensiones de lienzo: sello blanco de Empresa, 865 × 1080 px; sello negro de Emprendimiento, 1638 × 2048 px. Las dimensiones del lienzo no equivalen a las dimensiones visibles del sello ni determinan por sí solas su tamaño mínimo.", "Algunos archivos de referencia analizados presentan estas dimensiones de lienzo: versión blanca de Empresa, 865 × 1080 px; versión negra de Emprendimiento, 1638 × 2048 px. Son dimensiones de esos archivos, no las dimensiones visibles ni el tamaño mínimo de reproducción.")
        .replace("El archivo digital maestro se recomienda con una dimensión mayor de al menos 2000 px; esa medida corresponde al archivo fuente y no al tamaño de visualización. Para impresión rasterizada, se recomienda 300 ppp al tamaño final. Para bordado, serigrafía u otros procesos, solicitar una prueba técnica al proveedor. Los tamaños mínimos definitivos dependerán de la legibilidad comprobada en el soporte final.", "Para una nueva exportación digital, se recomienda partir de un archivo oficial aprobado con una dimensión mayor de al menos 2000 px; esa medida corresponde al archivo fuente y no al tamaño de visualización. No ampliar los archivos rasterizados de referencia. Para impresión, se recomienda conservar 300 ppp al tamaño final. Para bordado, serigrafía u otros procesos, solicitar una prueba técnica al proveedor.")
        .replace("Definir el área de protección a partir del archivo maestro. El 10 % del ancho del sello por lado puede presentarse únicamente como propuesta inicial sujeta a validación institucional, no como regla técnica definitiva.\n\nPendiente de validación institucional.", "Mantener alrededor del sello un área libre equivalente, como mínimo, a la altura de la letra “B”, medida desde el archivo maestro. No usar el 10 % del ancho del sello como regla de área de protección.")
        .replace("Medidas mínimas sugeridas: 30 mm de ancho para impresión y 160 px de ancho para medios digitales.", "Medidas mínimas sugeridas de ancho visible, cuando la jerarquía visual lo permita: 30 mm para impresión y 160 px para medios digitales. Si el logotipo principal obligara a usar el sello más pequeño, no ampliarlo; adaptar la composición y validar que conserve legibilidad.");
    }
    if (section.id === "convivencia-marca") {
      body = body
        .replace("nunca al mismo tamaño que el logotipo principal", "nunca debe ser más grande que el logotipo principal")
        .replace("Mantener un margen mínimo equivalente a la altura de la letra “B” del sello alrededor del logotipo de la empresa.", "Mantener alrededor del sello un área libre equivalente, como mínimo, a la altura de la letra “B”, medida desde el archivo maestro.");
    }
    if (section.id === "materiales-impresos") {
      body = body
        .replace("Carta, membretes y sobres: sello a 10 mm del borde inferior derecho, en negro sobre blanco.", "Carta, membretes y sobres: reproducir el sello a un ancho mínimo sugerido de 30 mm cuando la jerarquía visual lo permita. Mantener 10 mm entre el límite exterior del área de protección y los bordes inferior y derecho. Usar la versión negra sobre fondos claros y la blanca sobre fondos oscuros.")
        .replace("Portada: sello en la esquina inferior derecha. Interior: pie de página centrado a 10 mm del borde.", "Portada: sello en la esquina inferior derecha. Interior: pie de página centrado, manteniendo 10 mm entre el límite exterior del área de protección y el borde inferior.")
        .replace("Usar 300 ppp al tamaño final. No ampliar el archivo rasterizado más de 150 %; si no se conservan 300 ppp, solicitar un archivo oficial con resolución adecuada.", "Conservar 300 ppp al tamaño final. No interpolar ni ampliar el archivo rasterizado; solicitar un archivo oficial con resolución suficiente para el tamaño de impresión.")
        .replace("No escalar el archivo maestro más allá de 150 %.", "No interpolar ni ampliar el archivo rasterizado; si se necesita un tamaño mayor, solicitar un archivo oficial con resolución suficiente.")
        .replace("300 ppp al tamaño final. No interpolar ni ampliar el archivo rasterizado; si se necesita un tamaño mayor, solicitar un archivo oficial con resolución suficiente.", "Se recomienda conservar 300 ppp al tamaño final. No interpolar ni ampliar el archivo rasterizado; solicitar un archivo oficial con resolución suficiente para el tamaño de impresión.")
        .replace("Sobre fondos de color, usar la versión blanca. Sobre texturas o fotografías, aplicar un panel sólido detrás del sello.", "Elegir la versión por contraste: negra sobre fondos claros y blanca sobre fondos oscuros. Sobre texturas o fotografías que reduzcan la legibilidad, colocar el sello sin alterarlo sobre un panel sólido independiente.");
    }
    if (section.id === "material-pop-promocional") {
      body = body
        .replace("Mínimo 300 ppp al tamaño final; verificar legibilidad a 3 m de distancia.", "Se recomiendan 300 ppp al tamaño final; verificar legibilidad a 3 m de distancia.")
        .replace("En señalética interior, acompañar el sello con la expresión “Somos una Empresa Con B de Bienestar”.", "En señalética interior, acompañar el sello con la expresión de la categoría reconocida: “Somos una Empresa Con B de Bienestar” o “Somos un Emprendimiento Con B de Bienestar”. Mantener el criterio de contraste: sello blanco sobre fondo oscuro y negro sobre fondo claro.");
    }
    if (section.id === "uniformes-textiles") {
      body = body
        .replace("Pecho izquierdo, sobre el corazón, en la versión monocromática correspondiente al color de la prenda.", "Pecho izquierdo, sobre el corazón: usar la versión blanca en prendas oscuras y la negra en prendas claras.")
        .replace("Definir el tamaño final mediante prueba de legibilidad; no se establecen mínimos definitivos en esta versión.", "Usar 30 mm como mínimo sugerido solo si la técnica lo permite y el sello no supera el logotipo principal. Validar tamaño y legibilidad mediante una prueba del proceso textil.")
        .replace("En bordado y otros procesos textiles, validar el tamaño final con una prueba técnica; aplicar el mínimo sugerido de 30 mm solo si la técnica y jerarquía visual lo permiten.", "Validar tamaño y legibilidad mediante una prueba del proceso textil; aplicar el mínimo sugerido de 30 mm solo si la técnica lo permite y el sello no supera el logotipo principal.");
    }
    if (section.id === "medios-digitales") {
      body = body
        .replace("Sello en el pie de página, alineado a la derecha, sobre fondo sólido.", "Sello de 160 px de ancho visible como mínimo sugerido, si la jerarquía lo permite, en el pie de página y alineado a la derecha; usar blanco sobre fondos oscuros y negro sobre fondos claros. El sello nunca debe ser más grande que el logotipo principal.")
        .replace("Usar la versión blanca sobre fondos oscuros y la negra sobre fondos claros. No aplicar efectos.", "Usar la versión blanca sobre fondos oscuros y la negra sobre fondos claros. Si el contraste es insuficiente, colocar el sello sin alterarlo sobre un panel sólido independiente. No aplicar efectos.");
    }
    if (section.id === "preguntas-frecuentes") {
      body = body
        .replace("Debe definirse mediante prueba de legibilidad con el archivo real.", "Los mínimos sugeridos de ancho visible son 30 mm en impresión y 160 px en medios digitales, cuando la jerarquía visual lo permita. Si el logotipo principal es menor, el sello no debe superarlo; adaptar la composición y confirmar la legibilidad. Las medidas definitivas quedan sujetas a validación institucional.")
        .replace("Los mínimos sugeridos son 30 mm de ancho en impresión y 160 px en medios digitales, cuando la jerarquía visual lo permita.", "Los mínimos sugeridos de ancho visible son 30 mm en impresión y 160 px en medios digitales, cuando la jerarquía visual lo permita.")
        .replace("Como mínimos sugeridos, usar 30 mm de ancho en impresión y 160 px en medios digitales cuando la jerarquía visual lo permita.", "Como mínimos sugeridos de ancho visible, usar 30 mm en impresión y 160 px en medios digitales cuando la jerarquía visual lo permita.");
    }
    return { ...section, body };
  });
  return (
    <div className="public-info-shell">
      <header className="public-info-header">
        <a className="public-info-brand" href="/informacion"><span>B</span>Con B de Bienestar</a>
        <nav className="public-info-nav" aria-label="Información pública">
          <a href="/informacion">Inicio</a>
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
          <section className="public-info-panel manual-public-intro"><span className="public-info-status">{manual.status} · Versión {manual.version}</span><h2>{manual.title}</h2><p>Documento institucional · Código {manual.code}</p></section>
          {consistentSections.length > 0 && <nav className="manual-table-of-contents" aria-label="Contenido del manual"><h2>Contenido</h2><ol>{consistentSections.map((section, index) => <li key={section.id}><a href={`#${section.id}`}>{index + 1}. {section.title}</a></li>)}</ol></nav>}
          <div className="manual-public-sections">{consistentSections.map((section, index) => <section id={section.id} className="manual-public-section" key={section.id}><header className="manual-public-section-heading"><span className="manual-public-section-number">{String(index + 1).padStart(2, "0")}</span><div><span className="manual-public-section-kicker">MANUAL DE USO · {manual.code}</span><h2>{section.title}</h2></div><span className="manual-public-section-version">{manual.version}</span></header>{section.id === "versiones-integridad-grafica" && <ManualCertificationSealDownloads />}<ManualApplicationExample sectionId={section.id} /><ManualSectionVisualSummary section={section} /><details className="manual-full-text"><summary>Leer el contenido oficial completo</summary><ManualSectionBody body={section.body} /></details></section>)}</div>
        </>
      </main>
    </div>
  );
}
