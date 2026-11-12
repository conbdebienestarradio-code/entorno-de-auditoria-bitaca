import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const MAX_MANUAL_PAGES = 250;
const MAX_SECTION_LENGTH = 20_000;
const MAX_SECTION_COUNT = 250;
const MAX_MANUAL_TEXT_LENGTH = MAX_SECTION_LENGTH * MAX_SECTION_COUNT;

export type CertificationManualPdfSection = { id: string; title: string; body: string };

export class ManualPdfExtractionError extends Error {}

function isHeading(line: string) {
  if (line.length > 160) return false;
  const numbered = /^(?:(?:\d+(?:\.\d+)*|[ivxlcdm]+)[.)]?\s+\S|(?:cap[ií]tulo|secci[oó]n|anexo|ap[eé]ndice)\b)/iu.test(line);
  const uppercase = line === line.toLocaleUpperCase("es") && /[A-ZÁÉÍÓÚÑ]/u.test(line) && /[A-ZÁÉÍÓÚÑ]{3}/u.test(line) && !/[.!?]$/u.test(line);
  return numbered || uppercase;
}

function sectionize(pages: string[]) {
  const lines = pages.flatMap((page, index) => page.split("\n").filter(Boolean).map((text) => ({ text, page: index + 1 })));
  const headings = lines.filter(({ text }) => isHeading(text)).length;
  const blocks: { title: string; body: string }[] = [];

  if (headings > 1) {
    let current: { title: string; body: string[] } | null = null;
    let preface: { start: number; end: number; body: string[] } | null = null;
    const flushPreface = () => {
      if (preface) blocks.push({ title: preface.start === preface.end ? `Página ${preface.start}` : `Páginas ${preface.start}–${preface.end}`, body: preface.body.join("\n") });
      preface = null;
    };
    const flushHeading = () => {
      if (current) blocks.push({ title: current.title, body: current.body.join("\n") });
      current = null;
    };

    for (const line of lines) {
      if (isHeading(line.text)) {
        flushPreface();
        flushHeading();
        current = { title: line.text, body: [] };
      } else if (current) {
        current.body.push(line.text);
      } else if (preface) {
        preface.end = line.page;
        preface.body.push(line.text);
      } else {
        preface = { start: line.page, end: line.page, body: [line.text] };
      }
    }
    flushPreface();
    flushHeading();
  } else {
    pages.forEach((page, index) => {
      if (page) blocks.push({ title: `Página ${index + 1}`, body: page });
    });
  }

  const sections = blocks.flatMap((block) => {
    const chunks: string[] = [];
    let remaining = block.body.trim();
    while (remaining.length > MAX_SECTION_LENGTH) {
      let splitAt = remaining.lastIndexOf("\n", MAX_SECTION_LENGTH);
      if (splitAt < MAX_SECTION_LENGTH / 2) splitAt = MAX_SECTION_LENGTH;
      chunks.push(remaining.slice(0, splitAt).trim());
      remaining = remaining.slice(splitAt).trim();
    }
    chunks.push(remaining);
    return chunks.map((body, index) => ({ title: chunks.length > 1 ? `${block.title} · continuación ${index + 1}` : block.title, body }));
  });

  if (sections.length > MAX_SECTION_COUNT) throw new ManualPdfExtractionError("El manual supera el máximo de 250 secciones editables que admite el portal.");
  const slugCounts = new Map<string, number>();
  return sections.map((section, index) => {
    const base = section.title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70) || `seccion-${index + 1}`;
    const count = (slugCounts.get(base) ?? 0) + 1;
    slugCounts.set(base, count);
    return { id: `manual-${base}${count > 1 ? `-${count}` : ""}`, title: section.title, body: section.body };
  });
}

export async function extractCertificationManual(pdfBuffer: Buffer) {
  const loadingTask = getDocument({ data: Uint8Array.from(pdfBuffer), useSystemFonts: true });
  try {
    const document = await loadingTask.promise;
    if (document.numPages > MAX_MANUAL_PAGES) throw new ManualPdfExtractionError("El portal admite manuales de hasta 250 páginas.");

    const pages: string[] = [];
    const pagesWithoutText: number[] = [];
    let totalTextLength = 0;
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      let pageText = "";
      for (const item of content.items) {
        if (!("str" in item) || typeof item.str !== "string") continue;
        pageText += item.str;
        pageText += item.hasEOL ? "\n" : " ";
      }
      pageText = pageText.split(/\r?\n/).map((line) => line.replace(/[\t ]+/g, " ").trim()).filter(Boolean).join("\n");
      if (!pageText) pagesWithoutText.push(pageNumber);
      totalTextLength += pageText.length;
      if (totalTextLength > MAX_MANUAL_TEXT_LENGTH) throw new ManualPdfExtractionError("El texto extraído supera el máximo de contenido editable del portal.");
      pages.push(pageText);
    }

    const sections = sectionize(pages);
    return { pageCount: document.numPages, pagesWithText: document.numPages - pagesWithoutText.length, pagesWithoutText, sections };
  } finally {
    await loadingTask.destroy();
  }
}
