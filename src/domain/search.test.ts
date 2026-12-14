import { describe, expect, it } from "vitest";
import { seedParts } from "./seed";
import { editDistance, findInStockEquivalent, normalize, searchParts } from "./search";

const names = (q: string, o = {}) => searchParts(seedParts, q, o).map((h) => h.part.sku);

describe("normalize", () => {
  it("tira acento e símbolos", () => {
    expect(normalize("Bomba d'água  ÓLEO!")).toBe("bomba d agua oleo");
  });
});

describe("editDistance", () => {
  it("conta trocas e respeita o limite", () => {
    expect(editDistance("pastilha", "patilha")).toBe(1);
    expect(editDistance("abc", "xyz", 1)).toBe(2);
  });
});

describe("searchParts", () => {
  it("acha por nome e veículo", () => {
    const r = names("pastilha gol");
    expect(r).toEqual(expect.arrayContaining(["PST-0412", "PST-0418", "PST-0425"]));
    expect(r).not.toContain("FIL-0310");
  });

  it("tolera erro de digitação e sinônimo", () => {
    expect(names("patilha gol")).toContain("PST-0412");
    expect(names("pastlha gol")).toContain("PST-0412");
  });

  it("filtra pelo ano do veículo", () => {
    expect(names("pastilha gol 2010")).toContain("PST-0412");
    expect(names("pastilha gol 2020")).toHaveLength(0);
  });

  it("acha por código interno, OEM e código de barras", () => {
    expect(names("PST-0418")[0]).toBe("PST-0418");
    expect(names("5u0698151b")[0]).toBe("PST-0425");
    expect(names("7890000002317")).toEqual(["DSC-0231"]);
  });

  it("não devolve nada quando uma palavra não bate", () => {
    expect(names("pastilha foguete")).toEqual([]);
  });

  it("coloca quem tem saldo na frente em caso de empate de relevância", () => {
    const r = searchParts(seedParts, "pastilha gol");
    const outIndex = r.findIndex((h) => h.part.stock === 0);
    const lastInStock = r.map((h) => h.part.stock > 0).lastIndexOf(true);
    expect(outIndex).toBeGreaterThan(lastInStock);
  });

  it("só com saldo", () => {
    expect(names("pastilha gol", { onlyInStock: true })).not.toContain("PST-0425");
  });

  it("sugere equivalente em estoque quando a peça falta", () => {
    const trw = seedParts.find((p) => p.sku === "PST-0425")!;
    expect(findInStockEquivalent(trw, seedParts)?.sku).toBe("PST-0412");
  });
});
