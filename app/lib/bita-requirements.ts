import type { SheetData } from "read-excel-file/browser";

export const bitaEntityTypes = ["empresa", "emprendimiento"] as const;
export type BitaEntityType = typeof bitaEntityTypes[number];

export const bitaRegistrationCodes = {
  empresa: "GOB-01",
  emprendimiento: "GOB-13",
} as const;

const yesRules: readonly { code: string; field: string; claim: string; question?: RegExp }[] = [
  { code: "GOB-02", field: "codigoEtica", claim: "La organización declara que cuenta con un código de ética." },
  { code: "TRA-04", field: "planesSeguridad", claim: "La organización declara que cuenta con planes de seguridad y prevención de accidentes." },
  { code: "AMB-09", field: "programaSeparacion", claim: "La organización declara que cuenta con un programa de separación de residuos." },
  { code: "GOB-10", field: "formacionSostenibilidad", claim: "La organización declara que ofrece formación en sostenibilidad a sus colaboradores." },
  { code: "TRA-04", field: "planesSalud", claim: "La organización declara que sus colaboradores disponen de planes de salud laboral." },
  { code: "COM-04", field: "diversidad", claim: "La organización declara que aplica prácticas de diversidad, equidad e inclusión." },
  { code: "COM-04", field: "inclusiónMinoritarios", claim: "La organización declara que cuenta con una política de inclusión de grupos minoritarios." },
  { code: "COM-13", field: "evaluacionProveedores", claim: "La organización declara que evalúa el impacto de sus proveedores." },
  { code: "COM-11", field: "voluntariado", claim: "La organización declara que cuenta con programas de voluntariado corporativo." },
  { code: "COM-08", field: "donaciones", claim: "La organización declara que cuenta con un programa de donaciones." },
  { code: "CLI-08", field: "satisfaccionClientes", claim: "La organización declara que cuenta con una herramienta para medir la satisfacción de sus clientes." },
  { code: "TRA-12", field: "mejoramientoDesempeño", question: /\bevalu(?:acion(?:es)?|ar|a|an)\b.*\bdesempeno\b/, claim: "La organización declara que evalúa el desempeño de sus colaboradores." },
  { code: "AMB-07", field: "tratamientoAgua", question: /\b(?:aguas? residuales?|efluentes?)\b/, claim: "La organización declara que trata o depura aguas residuales." },
  { code: "AMB-01", field: "presupuestoEficiencia", question: /\b(?:eficiencia|ahorro) energetic[oa]\b/, claim: "La organización declara que destina presupuesto a proyectos de eficiencia o ahorro energético." },
  { code: "TRA-11", field: "calidadAireInterior", question: /\b(?:monitoreo|monitorea[rn]?|monitorizacion|monitoriza[rn]?|medir|medicion|sensores?)\b/, claim: "La organización declara que mide o monitorea la calidad del aire interior." },
  { code: "COM-10", field: "alianzas", question: /\b(?:responsabilidad social|asociacion civica|camara[s]? de comercio|instituciones academicas|organizaciones comunitarias)\b/, claim: "La organización declara que cuenta con alianzas de carácter cívico o de responsabilidad social." },
];

const measuredRules = [
  { code: "AMB-02", yesField: "conoceConsumoEnergetico", valueField: "consumoEnergetico", measure: "energy", claim: "La organización declara que mide su consumo energético e informa una cifra en kWh." },
  { code: "AMB-06", yesField: "conoceConsumoAgua", valueField: "consumoAgua", measure: "percent", claim: "La organización declara conocer el uso de agua e informa un porcentaje para verificar con su registro." },
  { code: "AMB-09", yesField: "conoceDesechosReciclados", valueField: "desechosReciclados", measure: "percent", claim: "La organización informa el porcentaje de desechos reciclados." },
  { code: "AMB-09", yesField: "conoceDesechosReutilizados", valueField: "desechosReutilizados", measure: "tons", claim: "La organización informa la cantidad de desechos reutilizados." },
  { code: "AMB-09", yesField: "conoceEnvasesReutilizados", valueField: "envasesReutilizados", measure: "count", claim: "La organización informa la cantidad de envases reutilizados." },
  { code: "COM-05", yesField: "conoceRelacionIngreso", valueField: "relacionIngresoSexos", measure: "ratio", claim: "La organización informa la relación entre los ingresos de hombres y mujeres para su verificación." },
] as const;

type BitaMeasure = typeof measuredRules[number]["measure"];

type BitaSuggestion = { code: string; reason: string };
type BitaCatalogRequirement = { code: string; title: string; requestedEvidence?: string; bitaReference: string | null };
const registrationCodes = new Set<string>(Object.values(bitaRegistrationCodes));

const numericFields = new Set(measuredRules.flatMap(({ yesField, valueField }) => [normalizeBitaText(yesField), normalizeBitaText(valueField)]));
const relevantFields = new Set([
  ...yesRules.map(({ field }) => normalizeBitaText(field)),
  ...numericFields,
  "colaboradores", "nombreempresa", "tipoempresa",
]);

export function normalizeBitaText(value: unknown) {
  return typeof value === "string"
    ? value.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase().replace(/\s+/g, " ")
    : "";
}

export function getBitaEntityType(value: unknown): BitaEntityType | null {
  const type = normalizeBitaText(value);
  return type === "empresa" || type === "emprendimiento" ? type : null;
}

function normalizeBitaQuestion(value: unknown) {
  return normalizeBitaText(value).replace(/^¿\s*|[?.!]+$/g, "").trim();
}

function getBitaQuestionTopic(question: string) {
  return question
    .replace(/^(dispone|cuenta|tiene|implementa|aplica|utiliza) (?:la empresa o el emprendimiento|la empresa|el emprendimiento|la organizacion) /, "$1 ")
    .replace(/^(?:(?:su|la) (?:organizacion|empresa|emprendimiento) )?(?:cuenta con|dispone de|tiene|implementa|aplica|utiliza) (?:su |un |una |los |las |el |la )?/, "");
}

function getBitaReferences(value: string | null | undefined) {
  return (value ?? "").split(/[,;\n]/).map(normalizeBitaText).filter(Boolean);
}

function hasBitaMeasure(value: unknown, measure: BitaMeasure, requirePositive: boolean) {
  const text = normalizeBitaText(value);
  if (measure === "energy") {
    return typeof value === "number" ? Number.isFinite(value) && value >= 0 : /^\d+(?:[., ]\d+)*(?:\s*kwh)?$/.test(text);
  }
  if (measure === "ratio" && text.includes(":")) {
    const terms = text.split(":").map((term) => term.trim());
    return terms.length === 2 && terms.every((term) => /^\d+(?:[.,]\d+)?$/.test(term) && Number(term.replace(",", ".")) > 0);
  }
  const suffix = { percent: /\s*%$/, tons: /\s*(?:t|ton|toneladas?)$/, ratio: /$^/, count: /\s*(?:envases?|embalajes?|unidades?)$/ }[measure];
  const numberText = text.replace(suffix, "");
  if (typeof value !== "number" && !/^\d+(?:[.,]\d+)?$/.test(numberText)) return false;
  const amount = typeof value === "number" ? value : Number(numberText.replace(",", "."));
  return Number.isFinite(amount) && amount >= 0 && (measure !== "percent" || amount <= 100)
    && (!(requirePositive || measure === "ratio") || amount > 0) && (measure !== "count" || Number.isInteger(amount));
}

function declaresCollaborators(value: unknown) {
  if (typeof value === "number") return Number.isInteger(value) && value > 0;
  const text = normalizeBitaText(value).replace(/\s+(?:colaboradores|empleados|trabajadores)$/, "");
  if (/^\d+$/.test(text)) return Number(text) > 0;
  const range = text.match(/^(?:de |entre )?(\d+)\s*(?:[-–—]|a|y)\s*(\d+)$/);
  if (range) return Number(range[1]) > 0 && Number(range[1]) <= Number(range[2]);
  const minimum = text.match(/^(?:mas de\s*|>\s*)(\d+)$/);
  if (minimum) return Number.isFinite(Number(minimum[1]));
  const inclusiveMinimum = text.match(/^(\d+)\s*(?:\+|o mas)$/);
  return !!inclusiveMinimum && Number(inclusiveMinimum[1]) > 0;
}

export function analyzeBitaSheets(sheets: SheetData[], catalog?: BitaCatalogRequirement[]) {
  const candidates = sheets.flatMap((rows) => {
    const headerIndex = rows.slice(0, 10).findIndex((row) => {
      const columns = row.map(normalizeBitaText);
      return ["campo", "respuesta", "estado"].every((label) => columns.includes(label));
    });
    return headerIndex < 0 ? [] : [{ rows, headerIndex }];
  });
  if (candidates.length !== 1) {
    throw new Error(candidates.length
      ? "El Excel contiene más de una hoja de respuestas. Usa el archivo de una sola evaluación."
      : "No se encontraron las columnas Campo, Respuesta y Estado del Excel de Bítaca.");
  }
  const { rows, headerIndex } = candidates[0];
  const columns = rows[headerIndex].map(normalizeBitaText);
  if (["campo", "pregunta", "respuesta", "estado", "partes"].some((label) => columns.indexOf(label) !== columns.lastIndexOf(label))) {
    throw new Error("El Excel contiene columnas de respuestas repetidas.");
  }
  const fieldIndex = columns.indexOf("campo");
  const questionIndex = columns.indexOf("pregunta");
  const answerIndex = columns.indexOf("respuesta");
  const statusIndex = columns.indexOf("estado");
  const partsIndex = columns.indexOf("partes");
  const answers = new Map<string, { value: SheetData[number][number]; question: string } | null>();

  for (const row of rows.slice(headerIndex + 1)) {
    const field = normalizeBitaText(row[fieldIndex]);
    if (!field) continue;
    const status = normalizeBitaText(row[statusIndex]);
    const parts = row[partsIndex];
    const singlePart = partsIndex < 0 || parts == null || parts === "" || parts === 1 || parts === "1";
    answers.set(field, !answers.has(field) && status === "answered" && singlePart ? {
      value: row[answerIndex],
      question: normalizeBitaQuestion(row[questionIndex]),
    } : null);
  }

  const positiveAnswers = new Map([...answers].flatMap(([field, answer]) => {
    if (!answer || field === "nombreempresa" || field === "tipoempresa") return [];
    if (answer.value !== true && !["si", "yes"].includes(normalizeBitaText(answer.value))) return [];
    return [[field, getBitaQuestionTopic(answer.question)] as const];
  }));
  const suggestions = new Map<string, BitaSuggestion>();
  for (const { code, field, claim, question } of yesRules) {
    const key = normalizeBitaText(field);
    if (!positiveAnswers.has(key) || (question && !question.test(answers.get(key)?.question ?? ""))) continue;
    if (!suggestions.has(code)) suggestions.set(code, { code, reason: claim });
  }
  for (const { code, yesField, valueField, measure, claim } of measuredRules) {
    if (suggestions.has(code) || !positiveAnswers.has(normalizeBitaText(yesField))) continue;
    if (hasBitaMeasure(answers.get(normalizeBitaText(valueField))?.value, measure, code === "AMB-09")) suggestions.set(code, { code, reason: claim });
  }
  if (declaresCollaborators(answers.get("colaboradores")?.value)) {
    suggestions.set("TRA-01", { code: "TRA-01", reason: "La organización declara una cantidad o rango de colaboradores que puede verificarse con la nómina." });
  }

  for (const { code, title, requestedEvidence, bitaReference } of catalog ?? []) {
    if (registrationCodes.has(code) || code === "AMB-02") continue;
    const references = getBitaReferences(bitaReference);
    const normalizedCode = normalizeBitaText(code);
    const catalogTopics = [normalizeBitaQuestion(title), normalizeBitaQuestion(requestedEvidence)];
    const fields = [...positiveAnswers].filter(([field, topic]) => !numericFields.has(field) && (
      references.includes(field) || (!references.length && (field === normalizedCode || (!!topic && catalogTopics.includes(topic))))
    )).map(([field]) => field);
    if (!fields.length) continue;
    if (!suggestions.has(code)) {
      suggestions.set(code, { code, reason: `Respuesta afirmativa en Bítaca: ${fields.join(", ")}.` });
    }
  }
  if (![...relevantFields].some((field) => answers.has(field)) && !suggestions.size) {
    throw new Error("No se encontraron campos de la evaluación de Bítaca en esta hoja.");
  }

  const organizationName = answers.get("nombreempresa")?.value;
  const activeCodes = catalog && new Set(catalog.map(({ code }) => code));
  return {
    organizationName: typeof organizationName === "string" ? organizationName.trim() : "",
    entityType: getBitaEntityType(answers.get("tipoempresa")?.value),
    suggestions: [...suggestions.values()].filter(({ code }) => !activeCodes || activeCodes.has(code)),
  };
}

export function getBitaOrganizationMismatch(excelName: string, activeOrganizationName: string) {
  const normalizeName = (name: string) => normalizeBitaText(name.replace(/&/g, " y "));
  const normalizedName = normalizeName(excelName);
  if (!normalizedName) return "No se pudo identificar la organización en el archivo de Bítaca.";
  if (normalizedName !== normalizeName(activeOrganizationName)) {
    return "El nombre de la organización no coincide con el del expediente seleccionado.";
  }
  return null;
}
