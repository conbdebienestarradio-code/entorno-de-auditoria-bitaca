import type { SheetData } from "read-excel-file/browser";

export const bitaEntityTypes = ["empresa", "emprendimiento"] as const;
export type BitaEntityType = typeof bitaEntityTypes[number];

export const bitaRegistrationCodes = {
  empresa: "GOB-01",
  emprendimiento: "GOB-13",
} as const;

const yesRules = [
  { code: "GOB-02", field: "codigoEtica", claim: "La organización declara que cuenta con un código de ética." },
  { code: "TRA-04", field: "planesSeguridad", claim: "La organización declara que cuenta con planes de seguridad y prevención de accidentes." },
  { code: "AMB-09", field: "programaSeparacion", claim: "La organización declara que cuenta con un programa de separación de residuos." },
] as const;

type BitaSuggestion = { code: string; reason: string };
type BitaCatalogRequirement = { code: string; title: string; bitaReference: string | null };
const registrationCodes = new Set<string>(Object.values(bitaRegistrationCodes));

const relevantFields = new Set([
  ...yesRules.map(({ field }) => field.toLowerCase()),
  "conoceconsumoenergetico", "consumoenergetico", "nombreempresa", "tipoempresa",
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
  return question.replace(/^(?:(?:su|la) (?:organizacion|empresa|emprendimiento) )?(?:cuenta con|dispone de|tiene|implementa|aplica|utiliza) (?:su |un |una |los |las |el |la )?/, "");
}

function getBitaReferences(value: string | null | undefined) {
  return (value ?? "").split(/[,;\n]/).map(normalizeBitaText).filter(Boolean);
}

export function analyzeBitaSheets(sheets: SheetData[], catalog: BitaCatalogRequirement[] = []) {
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
  const matchedFields = new Set<string>();
  for (const { code, field, claim } of yesRules) {
    if (!positiveAnswers.has(field.toLowerCase())) continue;
    suggestions.set(code, { code, reason: claim });
    matchedFields.add(field.toLowerCase());
  }
  const energy = answers.get("consumoenergetico")?.value;
  const measuredEnergy = typeof energy === "number"
    ? Number.isFinite(energy) && energy >= 0
    : /^\d+(?:[., ]\d+)*(?:\s*kwh)?$/.test(normalizeBitaText(energy));
  if (positiveAnswers.has("conoceconsumoenergetico") && measuredEnergy) {
    suggestions.set("AMB-02", { code: "AMB-02", reason: "La organización declara que mide su consumo energético e informa una cifra en kWh." });
    matchedFields.add("conoceconsumoenergetico");
  }

  for (const { code, title, bitaReference } of catalog) {
    if (registrationCodes.has(code) || (code === "AMB-02" && !measuredEnergy)) continue;
    const references = getBitaReferences(bitaReference);
    const normalizedCode = normalizeBitaText(code);
    const normalizedTitle = normalizeBitaQuestion(title);
    const fields = [...positiveAnswers].filter(([field, topic]) => references.includes(field) || (
      !references.length && (field === normalizedCode || (!!topic && topic === normalizedTitle))
    )).map(([field]) => field);
    if (!fields.length) continue;
    for (const field of fields) matchedFields.add(field);
    if (!suggestions.has(code)) {
      suggestions.set(code, { code, reason: `Respuesta afirmativa en Bítaca: ${fields.join(", ")}.` });
    }
  }
  if (![...relevantFields].some((field) => answers.has(field)) && !matchedFields.size) {
    throw new Error("No se encontraron campos de la evaluación de Bítaca en esta hoja.");
  }

  const organizationName = answers.get("nombreempresa")?.value;
  return {
    organizationName: typeof organizationName === "string" ? organizationName.trim() : "",
    entityType: getBitaEntityType(answers.get("tipoempresa")?.value),
    suggestions: [...suggestions.values()],
    unmatchedPositiveFields: [...positiveAnswers.keys()].filter((field) => !matchedFields.has(field)),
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
