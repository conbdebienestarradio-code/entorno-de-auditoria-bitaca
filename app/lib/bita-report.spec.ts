import { describe, expect, it } from "vitest";

import { formatBitaReportScore } from "./bita-report";

describe("Bítaca maturity levels", () => {
  it.each([
    ["0", "Iniciante"],
    ["49.99999999999999999", "Iniciante"],
    ["50", "Desarrollada"],
    ["64", "Desarrollada"],
    ["69,999", "Desarrollada"],
    ["70", "Avanzada"],
    ["84.99", "Avanzada"],
    ["85", "Líder"],
    ["100.00", "Líder"],
  ])("classifies %s as %s without rounding", (score, level) => {
    expect(formatBitaReportScore(score)).toBe(`${score} / ${level}`);
  });

  it.each([null, "", "sin puntaje", "-1", "100.00001", "128.5"])("leaves %s unclassified", (score) => {
    expect(formatBitaReportScore(score)).toBe(score);
  });
});
