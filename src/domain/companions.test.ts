import { describe, expect, it } from "vitest";
import { suggestCompanions } from "./companions";
import { seedParts } from "./seed";

describe("suggestCompanions", () => {
  it("sugere disco e fluido para quem leva pastilha", () => {
    const s = suggestCompanions({ p1: 1 }, seedParts).map((p) => p.sku);
    expect(s).toEqual(["DSC-0231", "FLU-0107"]);
  });
  it("não repete o que já está no carrinho", () => {
    const s = suggestCompanions({ p1: 1, p4: 1 }, seedParts).map((p) => p.sku);
    expect(s).not.toContain("DSC-0231");
    expect(s).toContain("FLU-0107");
  });
  it("não sugere um tipo de peça que já está no carrinho, mesmo de outra marca", () => {
    const s = suggestCompanions({ p2: 1, p4: 1 }, seedParts).map((p) => p.sku);
    expect(s).toEqual(["FLU-0107"]);
  });
  it("carrinho vazio não sugere nada", () => {
    expect(suggestCompanions({}, seedParts)).toEqual([]);
  });
});
