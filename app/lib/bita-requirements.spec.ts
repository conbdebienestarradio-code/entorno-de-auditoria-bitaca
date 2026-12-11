import { describe, expect, it } from "vitest";
import type { SheetData } from "read-excel-file/browser";

import { analyzeBitaSheets as analyze, getBitaOrganizationMismatch } from "./bita-requirements";

const headers = ["Campo", "Pregunta", "Respuesta", "Tipo", "Estado", "Depende de", "Parte", "Partes"];
const organizationName = "Organización de prueba";
const sheet = (...rows: SheetData): SheetData => [headers, ["nombreEmpresa", null, organizationName, "string", "answered"], ...rows];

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

  it("includes all linked catalog documents, without duplicates or a fixed limit", () => {
    const catalog = [
      { code: "TRA-04", title: "Salud y seguridad", bitaReference: null },
      { code: "TRA-05", title: "Capacitación de seguridad", bitaReference: "capacitacionSeguridad, planesSeguridad" },
      { code: "TRA-06", title: "Canal de seguridad", bitaReference: "planesSeguridad" },
      { code: "AMB-06", title: "Registro del consumo de agua", bitaReference: null },
      { code: "CLI-06", title: "Contacto de atención", bitaReference: "servicioCliente" },
      { code: "CLI-07", title: "Opiniones públicas", bitaReference: null },
      { code: "TRA-19", title: "Bienestar laboral", requestedEvidence: "Encuesta de satisfacción del empleado", bitaReference: null },
      { code: "GOB-13", title: "Registro de emprendimiento", bitaReference: "planesSeguridad" },
    ];
    const result = analyze([sheet(
      ["planesSeguridad", null, "Sí", "string", "answered"],
      ["capacitacionSeguridad", null, true, "boolean", "answered"],
      ["registroAgua", "¿Su empresa cuenta con un registro del consumo de agua?", "Sí", "string", "answered"],
      ["servicioCliente", null, "Sí", "string", "answered"],
      ["CLI-07", "Opiniones públicas", "Sí", "string", "answered"],
      ["encuestaSatisfaccion", "¿Dispone la Empresa o el Emprendimiento de una encuesta de satisfacción del empleado?", "Sí", "string", "answered"],
      ["conoceODS", "¿Conoce los ODS?", "Sí", "string", "answered"],
    )], catalog);
    expect(result.suggestions.map(({ code }) => code)).toEqual(["TRA-04", "TRA-05", "TRA-06", "AMB-06", "CLI-06", "CLI-07", "TRA-19"]);
    expect(result.suggestions.find(({ code }) => code === "TRA-05")?.basis.map(({ sources }) => sources[0].field)).toEqual(["planesSeguridad", "capacitacionSeguridad"]);
    expect(result.suggestions.find(({ code }) => code === "TRA-19")?.basis[0].sources).toEqual([{
      field: "encuestaSatisfaccion", question: "¿Dispone la Empresa o el Emprendimiento de una encuesta de satisfacción del empleado?", answer: "Sí",
    }]);
  });

  it("does not suggest linked requirements for negative or unreliable answers", () => {
    const catalog = [
      { code: "CLI-06", title: "Contacto de atención", bitaReference: "servicioCliente, lineaDeAtencion" },
      { code: "AMB-02", title: "Medición de energía", bitaReference: "conoceConsumoEnergetico" },
      { code: "GOB-05", title: "Política de denuncia", bitaReference: null },
    ];
    expect(analyze([sheet(
      ["servicioCliente", null, "No", "string", "answered"],
      ["lineaDeAtencion", null, "Sí", "string", "not_asked"],
      ["conoceConsumoEnergetico", null, "Sí", "string", "answered"],
      ["interesDenuncia", "¿Le gustaría tener una política de denuncia?", "Sí", "string", "answered"],
    )], catalog).suggestions).toEqual([]);
  });

  it("maps the questionnaire across impact areas, even when the catalog titles are worded differently", () => {
    const yes = (field: string, question: string | null = null) => [field, question, "Sí", "string", "answered"];
    const result = analyze([sheet(
      yes("formacionSostenibilidad"),
      yes("planesSalud"),
      yes("diversidad"),
      yes("inclusiónMinoritarios"),
      yes("evaluacionProveedores"),
      yes("voluntariado"),
      yes("donaciones"),
      yes("satisfaccionClientes"),
      yes("tratamientoAgua", "¿Cuenta con plantas de tratamiento de aguas residuales?"),
      yes("presupuestoEficiencia", "¿Cuenta con presupuesto para proyectos de eficiencia energética?"),
      yes("calidadAireInterior", "¿Dispone de sensores para la calidad del aire interior?"),
      yes("alianzas", "¿Dispone de alianzas para el ejercicio de la responsabilidad social?"),
      yes("mejoramientoDesempeño", "¿Tiene prácticas de evaluación del desempeño de los colaboradores?"),
    )]);
    expect(result.suggestions.map(({ code }) => code).sort()).toEqual([
      "AMB-01", "AMB-07", "CLI-08", "COM-04", "COM-08", "COM-10", "COM-11", "COM-13", "GOB-10", "TRA-04", "TRA-11", "TRA-12",
    ]);
  });

  it("requires usable figures or declared staffing before proposing evidence for indicators", () => {
    const result = analyze([sheet(
      ["colaboradores", null, "Entre 11 y 50 colaboradores", "string", "answered"],
      ["conoceConsumoAgua", null, "Sí", "string", "answered"],
      ["consumoAgua", null, "32,5%", "string", "answered"],
      ["conoceDesechosReciclados", null, "Sí", "string", "answered"],
      ["desechosReciclados", null, "46 %", "string", "answered"],
      ["conoceDesechosReutilizados", null, "Sí", "string", "answered"],
      ["desechosReutilizados", null, "3 toneladas", "string", "answered"],
      ["conoceRelacionIngreso", null, "Sí", "string", "answered"],
      ["relacionIngresoSexos", null, "1:1,05", "string", "answered"],
    )]);
    expect(result.suggestions.map(({ code }) => code)).toEqual(["AMB-06", "AMB-09", "COM-05", "TRA-01"]);
    expect(result.suggestions.find(({ code }) => code === "AMB-09")?.basis.map(({ sources }) => sources.map(({ field, answer }) => [field, answer]))).toEqual([
      [["conoceDesechosReciclados", "Sí"], ["desechosReciclados", "46 %"]],
      [["conoceDesechosReutilizados", "Sí"], ["desechosReutilizados", "3 toneladas"]],
    ]);
  });

  it("links specific documents only if the question states the required practice", () => {
    const yes = (field: string, question: string) => [field, question, true, "boolean", "answered"];
    const result = analyze([sheet(
      yes("protocoloEmergencias", "¿Cuenta con capacitación anual y simulacros de emergencia?"),
      yes("diversidad", "¿Aplica una política formal de no discriminación?"),
      yes("mecanismoColaboradores", "¿Cuenta con un mecanismo formal para recibir sugerencias y quejas?"),
      yes("inclusiónMinoritarios", "¿Cuenta con una política de contratación inclusiva?"),
      yes("flota", "¿Tiene políticas de uso de vehículos y optimización de cargas?"),
    )]);
    expect(result.suggestions.map(({ code }) => code).sort()).toEqual(["AMB-05", "COM-02", "COM-04", "TRA-05", "TRA-16", "TRA-18"]);
    expect(result.suggestions.find(({ code }) => code === "COM-04")?.basis.flatMap(({ sources }) => sources.map(({ field }) => field))).toEqual(["diversidad", "inclusiónMinoritarios"]);
    expect(analyze([sheet(yes("protocoloEmergencias", "¿Existe un protocolo y un sistema de alerta temprana?"))], [
      { code: "TRA-05", title: "Capacitación y simulacros anuales", bitaReference: "protocoloEmergencias" },
    ]).suggestions).toEqual([]);
  });

  it("keeps distinct supporting questions without repeating a field matched by a built-in and a catalog rule", () => {
    const result = analyze([sheet(
      ["planesSeguridad", "¿Disponen de planes de seguridad?", true, "boolean", "answered"],
      ["planesSalud", "¿Disponen de planes de salud laboral?", "Sí", "string", "answered"],
    )], [{ code: "TRA-04", title: "Políticas de salud y seguridad", bitaReference: "planesSeguridad, planesSalud" }]);
    expect(result.suggestions).toHaveLength(1);
    expect(result.suggestions[0].basis.flatMap(({ sources }) => sources)).toEqual([
      { field: "planesSeguridad", question: "¿Disponen de planes de seguridad?", answer: "Sí" },
      { field: "planesSalud", question: "¿Disponen de planes de salud laboral?", answer: "Sí" },
    ]);
  });

  it("does not infer documents from general topics, missing metrics, or zero recycling", () => {
    const result = analyze([sheet(
      ["conoceConsumoAgua", "¿Tiene registro del consumo de agua?", "Sí", "string", "answered"],
      ["consumoAgua", null, "125%", "string", "answered"],
      ["conoceDesechosReciclados", null, "Sí", "string", "answered"],
      ["desechosReciclados", null, "0%", "string", "answered"],
      ["conoceRelacionIngreso", null, "Sí", "string", "answered"],
      ["relacionIngresoSexos", null, "1:0", "string", "answered"],
      ["colaboradores", null, "0", "string", "answered"],
      ["tratamientoAgua", "¿Cuenta con plantas de tratamiento de agua potable?", "Sí", "string", "answered"],
      ["flota", "¿Cuenta con flota de transporte de carga?", "Sí", "string", "answered"],
      ["donaciones", null, false, "boolean", "answered"],
      ["protocoloEmergencias", "¿Cuenta con un protocolo de emergencia?", "Sí", "string", "answered"],
    )], [{ code: "AMB-06", title: "Registro del consumo de agua", bitaReference: "conoceConsumoAgua" }]);
    expect(result.suggestions).toEqual([]);
  });

  it("only suggests built-in links that are available in the active catalog", () => {
    const workbook = [sheet(["codigoEtica", null, true, "boolean", "answered"], ["voluntariado", null, true, "boolean", "answered"])];
    expect(analyze(workbook, [{ code: "COM-11", title: "Servicio comunitario", bitaReference: null }]).suggestions.map(({ code }) => code)).toEqual(["COM-11"]);
    expect(analyze(workbook, []).suggestions).toEqual([]);
  });

  it("rejects unrelated and multi-evaluation workbooks", () => {
    expect(() => analyze([[["Campo", "Respuesta"]]])).toThrow("Estado");
    expect(() => analyze([[headers, ["campoPersonalizado", null, "yes", "string", "answered"]]])).toThrow("No se encontraron campos");
    expect(() => analyze([sheet(), sheet()])).toThrow("más de una hoja");
  });
});

describe("getBitaOrganizationMismatch", () => {
  it("allows differences in case, spacing, and accents in the same organization name", () => {
    expect(getBitaOrganizationMismatch(analyze([sheet()]).organizationName, " ORGANIZACION   de prueba ")).toBeNull();
  });

  it("treats ampersands and the Spanish conjunction as equivalent in either name", () => {
    expect(getBitaOrganizationMismatch("Pérez y Asociados", "Pérez & Asociados")).toBeNull();
    expect(getBitaOrganizationMismatch("PÉREZ&Asociados", "Perez y Asociados")).toBeNull();
  });

  it("still rejects spelling differences and does not replace letters inside words", () => {
    expect(getBitaOrganizationMismatch("PPérez y Asociados", "Pérez & Asociados")).toContain("no coincide");
    expect(getBitaOrganizationMismatch("PérezyAsociados", "Pérez & Asociados")).toContain("no coincide");
  });

  it("rejects another organization after analyzing its answers", () => {
    const result = analyze([[headers,
      ["nombreEmpresa", null, "Otra organización", "string", "answered"],
      ["codigoEtica", null, "yes", "string", "answered"],
    ]]);
    expect(result.suggestions.map(({ code }) => code)).toEqual(["GOB-02"]);
    expect(getBitaOrganizationMismatch(result.organizationName, organizationName)).toContain("no coincide con el del expediente");
    expect(getBitaOrganizationMismatch(result.organizationName, "Otra organización")).toBeNull();
  });

  it("rejects a workbook whose name cannot be identified", () => {
    const withoutName = analyze([[headers, ["codigoEtica", null, "yes", "string", "answered"]]]);
    const ambiguousName = analyze([sheet(["nombreEmpresa", null, "Otra organización", "string", "answered"])]);
    expect(getBitaOrganizationMismatch(withoutName.organizationName, organizationName)).toContain("No se pudo identificar");
    expect(getBitaOrganizationMismatch(ambiguousName.organizationName, organizationName)).toContain("No se pudo identificar");
  });
});
