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

export const bitaRequirementCodes = [
  ...yesRules.map(({ code }) => code),
  "AMB-02",
  ...Object.values(bitaRegistrationCodes),
] as const;
export type BitaRequirementCode = typeof bitaRequirementCodes[number];

type BitaSuggestion = { code: BitaRequirementCode; reason: string };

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

export function analyzeBitaSheets(sheets: SheetData[], organization: { name: string; entityType: string | null }) {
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
  if (["campo", "respuesta", "estado", "partes"].some((label) => columns.indexOf(label) !== columns.lastIndexOf(label))) {
    throw new Error("El Excel contiene columnas de respuestas repetidas.");
  }
  const fieldIndex = columns.indexOf("campo");
  const answerIndex = columns.indexOf("respuesta");
  const statusIndex = columns.indexOf("estado");
  const partsIndex = columns.indexOf("partes");
  const answers = new Map<string, SheetData[number][number] | undefined>();

  for (const row of rows.slice(headerIndex + 1)) {
    const field = normalizeBitaText(row[fieldIndex]);
    if (!relevantFields.has(field)) continue;
    const status = normalizeBitaText(row[statusIndex]);
    const parts = row[partsIndex];
    const singlePart = partsIndex < 0 || parts == null || parts === "" || parts === 1 || parts === "1";
    answers.set(field, !answers.has(field) && status === "answered" && singlePart ? row[answerIndex] : undefined);
  }
  if (!answers.size) throw new Error("No se encontraron campos de la evaluación de Bítaca en esta hoja.");

  const organizationName = answers.get("nombreempresa");
  if (typeof organizationName !== "string" || !organizationName.trim()) {
    throw new Error("Excel rechazado: no se pudo identificar la organización en el archivo de Bítaca.");
  }
  if (normalizeBitaText(organizationName) !== normalizeBitaText(organization.name)) {
    throw new Error("Excel rechazado: el nombre de la organización no coincide con el del expediente seleccionado.");
  }
  const entityType = getBitaEntityType(answers.get("tipoempresa"));
  const storedType = getBitaEntityType(organization.entityType);
  if (entityType && storedType && entityType !== storedType) {
    throw new Error("Excel rechazado: el tipo de organización no coincide con el registrado en el expediente.");
  }

  const isYes = (field: string) => {
    const answer = answers.get(field.toLowerCase());
    return answer === true || ["si", "yes"].includes(normalizeBitaText(answer));
  };
  const suggestions: BitaSuggestion[] = yesRules.flatMap(({ code, field, claim }) =>
    isYes(field) ? [{ code, reason: claim }] : [],
  );
  const energy = answers.get("consumoenergetico");
  const measuredEnergy = typeof energy === "number"
    ? Number.isFinite(energy) && energy >= 0
    : /^\d+(?:[., ]\d+)*(?:\s*kwh)?$/.test(normalizeBitaText(energy));
  if (isYes("conoceConsumoEnergetico") && measuredEnergy) {
    suggestions.push({ code: "AMB-02", reason: "La organización declara que mide su consumo energético e informa una cifra en kWh." });
  }

  return {
    organizationName: organizationName.trim().slice(0, 200),
    entityType,
    suggestions,
  };
}
