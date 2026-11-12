import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

export async function extractBitaScore(pdfBuffer: Buffer) {
  const loadingTask = getDocument({ data: Uint8Array.from(pdfBuffer), useSystemFonts: true });
  const document = await loadingTask.promise;
  try {
    const pageCount = Math.min(document.numPages, 50);
    const pageText: string[] = [];
    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      pageText.push(content.items.map((item) => "str" in item && typeof item.str === "string" ? item.str : "").join(" "));
    }

    const text = pageText.join(" ");
    const matches = [...text.matchAll(/(?:puntaje|puntuaci[oó]n|score)(?:\s+(?:final|total|obtenido|de\s+impacto))?[^\d]{0,32}(\d{1,5}(?:[.,]\d+)?)/giu)];
    const preferred = matches.find((match) => /(?:puntaje|puntuaci[oó]n|score)\s+(?:final|obtenido|total)/iu.test(match[0]));
    const score = (preferred ?? matches[0])?.[1]?.replace(",", ".");
    return score && Number.isFinite(Number(score)) ? String(Number(score)) : null;
  } finally {
    await loadingTask.destroy();
  }
}
