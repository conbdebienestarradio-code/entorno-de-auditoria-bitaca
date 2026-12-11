import { describe, expect, it } from "vitest";
import type { SheetData } from "read-excel-file/browser";

import { analyzeBitaSheets } from "./bita-requirements";

const headers = ["Campo", "Pregunta", "Respuesta", "Tipo", "Estado", "Depende de", "Parte", "Partes"];
const sheet = (...rows: SheetData): SheetData => [headers, ...rows];

describe("analyzeBitaSheets", () => {
  it("reads the Bítaca sheet and proposes only the mapped evidence", () => {
    const result = analyzeBitaSheets([[["Portada"]], sheet(
      ["nombreEmpresa", null, "Organización de prueba", "string", "answered"],
      ["tipoEmpresa", null, "Emprendimiento", "string", "answered"],
      ["codigoEtica", null, "Sí", "string", "answered"],
      ["planesSeguridad", null, true, "boolean", "answered"],
      ["programaSeparacion", null, "YES", "string", "answered"],
      ["conoceConsumoEnergetico", null, "yes", "string", "answered"],
      ["consumoEnergetico", null, "1.250,5 kWh", "string", "answered", "conoceConsumoEnergetico", 1, 1],
      ["conoceODS", null, "yes", "string", "answered"],
    )]);
    expect(result).toMatchObject({ organizationName: "Organización de prueba", entityType: "emprendimiento" });
    expect(result.suggestions.map(({ code }) => code)).toEqual(["GOB-02", "TRA-04", "AMB-09", "AMB-02"]);
  });

  it("ignores unknown, omitted, contradictory and split responses", () => {
    const result = analyzeBitaSheets([sheet(
      ["codigoEtica", null, "yes", "string", "not_asked"],
      ["planesSeguridad", null, "unknown", "string", "answered"],
      ["programaSeparacion", null, "yes", "string", "answered"],
      ["programaSeparacion", null, "no", "string", "answered"],
      ["conoceConsumoEnergetico", null, "yes", "string", "answered"],
      ["consumoEnergetico", null, 200, "number", "answered", "conoceConsumoEnergetico", 1, 2],
    )]);
    expect(result.suggestions).toEqual([]);
  });

  it("requires both a yes and a usable energy figure", () => {
    expect(analyzeBitaSheets([sheet(
      ["conoceConsumoEnergetico", null, "no", "string", "answered"],
      ["consumoEnergetico", null, 0, "number", "answered"],
    )]).suggestions).toEqual([]);
    expect(analyzeBitaSheets([sheet(
      ["conoceConsumoEnergetico", null, "yes", "string", "answered"],
      ["consumoEnergetico", null, "unknown", "string", "answered"],
    )]).suggestions).toEqual([]);
  });

  it("rejects unrelated and multi-evaluation workbooks", () => {
    expect(() => analyzeBitaSheets([[["Campo", "Respuesta"]]])).toThrow("Estado");
    expect(() => analyzeBitaSheets([sheet(["campoPersonalizado", null, "yes", "string", "answered"])])).toThrow("No se encontraron campos");
    expect(() => analyzeBitaSheets([sheet(), sheet()])).toThrow("más de una hoja");
  });
});
