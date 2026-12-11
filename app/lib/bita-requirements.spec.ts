import { describe, expect, it } from "vitest";
import type { SheetData } from "read-excel-file/browser";

import { analyzeBitaSheets } from "./bita-requirements";

const headers = ["Campo", "Pregunta", "Respuesta", "Tipo", "Estado", "Depende de", "Parte", "Partes"];
const organization = { name: "Organización de prueba", entityType: "emprendimiento" };
const sheet = (...rows: SheetData): SheetData => [headers, ["nombreEmpresa", null, organization.name, "string", "answered"], ...rows];
const analyze = (sheets: SheetData[]) => analyzeBitaSheets(sheets, organization);

describe("analyzeBitaSheets", () => {
  it("reads the Bítaca sheet and proposes only the mapped evidence", () => {
    const result = analyze([[["Portada"]], sheet(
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
    const result = analyze([sheet(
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
    expect(analyze([sheet(
      ["conoceConsumoEnergetico", null, "no", "string", "answered"],
      ["consumoEnergetico", null, 0, "number", "answered"],
    )]).suggestions).toEqual([]);
    expect(analyze([sheet(
      ["conoceConsumoEnergetico", null, "yes", "string", "answered"],
      ["consumoEnergetico", null, "unknown", "string", "answered"],
    )]).suggestions).toEqual([]);
  });

  it("allows differences in case, spacing, and accents in the same organization name", () => {
    expect(analyzeBitaSheets([sheet()], { name: " ORGANIZACION   de prueba ", entityType: null }).organizationName).toBe(organization.name);
  });

  it("rejects another organization or a workbook whose name cannot be identified", () => {
    expect(() => analyze([[headers, ["nombreEmpresa", null, "Otra organización", "string", "answered"]]])).toThrow("no coincide con el del expediente");
    expect(() => analyze([[headers, ["codigoEtica", null, "yes", "string", "answered"]]])).toThrow("no se pudo identificar");
    expect(() => analyze([sheet(["nombreEmpresa", null, "Otra organización", "string", "answered"])])).toThrow("no se pudo identificar");
  });

  it("rejects a different type when the organization has a registered type", () => {
    expect(() => analyze([sheet(["tipoEmpresa", null, "empresa", "string", "answered"])])).toThrow("tipo de organización no coincide");
  });

  it("rejects unrelated and multi-evaluation workbooks", () => {
    expect(() => analyze([[["Campo", "Respuesta"]]])).toThrow("Estado");
    expect(() => analyze([[headers, ["campoPersonalizado", null, "yes", "string", "answered"]]])).toThrow("No se encontraron campos");
    expect(() => analyze([sheet(), sheet()])).toThrow("más de una hoja");
  });
});
