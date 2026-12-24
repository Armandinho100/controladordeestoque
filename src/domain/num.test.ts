import { describe, expect, it } from "vitest";
import { lerNumero } from "./num";

describe("lerNumero", () => {
  it("entende vírgula e ponto de milhar", () => {
    expect(lerNumero("1.234,50")).toBe(1234.5);
    expect(lerNumero("1.500")).toBe(1500);
    expect(lerNumero("89,9")).toBe(89.9);
    expect(lerNumero("6.5")).toBe(6.5);
    expect(lerNumero("abc")).toBeNaN();
  });
});
