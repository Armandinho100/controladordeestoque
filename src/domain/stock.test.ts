import { describe, expect, it } from "vitest";
import { seedParts } from "./seed";
import { applyCount, completeSale, InsufficientStockError, marginPct, stockLevel } from "./stock";

describe("stockLevel", () => {
  it("classifica ok, baixo e em falta", () => {
    expect(stockLevel({ stock: 8, minStock: 4 })).toBe("ok");
    expect(stockLevel({ stock: 4, minStock: 4 })).toBe("low");
    expect(stockLevel({ stock: 0, minStock: 4 })).toBe("out");
  });
});

describe("completeSale", () => {
  it("baixa o estoque, registra movimentação e soma o total", () => {
    const r = completeSale(seedParts, { p1: 2, p5: 1 }, "pix", new Date("2026-12-13T12:00:00Z"));
    expect(r.parts.find((p) => p.id === "p1")!.stock).toBe(6);
    expect(r.parts.find((p) => p.id === "p5")!.stock).toBe(23);
    expect(r.sale.total).toBeCloseTo(2 * 89.9 + 21.9, 2);
    expect(r.movements.map((m) => m.delta).sort((a, b) => a - b)).toEqual([-2, -1]);
    expect(r.movements.every((m) => m.ref === r.sale.id)).toBe(true);
  });

  it("não altera o estoque original", () => {
    completeSale(seedParts, { p1: 1 }, "dinheiro");
    expect(seedParts.find((p) => p.id === "p1")!.stock).toBe(8);
  });

  it("é tudo ou nada quando falta saldo em uma linha", () => {
    expect(() => completeSale(seedParts, { p1: 1, p3: 1 }, "pix")).toThrow(InsufficientStockError);
  });

  it("calcula imposto estimado dentro do preço sem aumentar o total", () => {
    const r = completeSale(seedParts, { p1: 1 }, "pix", new Date("2026-12-13T12:00:00Z"), {}, 6);
    expect(r.sale.total).toBe(seedParts.find((p) => p.id === "p1")!.price);
    expect(r.sale.estimatedTax).toBeCloseTo(r.sale.total * 0.06, 2);
    expect(r.sale.netProfit).toBeCloseTo(r.sale.total - seedParts.find((p) => p.id === "p1")!.cost - (r.sale.estimatedTax ?? 0), 2);
  });

  it("usa alíquota individual quando a peça tem exceção", () => {
    const parts = seedParts.map((p) => p.id === "p1" ? { ...p, taxRate: 3 } : p);
    const r = completeSale(parts, { p1: 1 }, "pix", new Date(), {}, 6);
    expect(r.sale.lines[0].taxRate).toBe(3);
    expect(r.sale.lines[0].estimatedTax).toBeCloseTo(r.sale.total * 0.03, 2);
  });

  it("recusa venda vazia", () => {
    expect(() => completeSale(seedParts, {}, "pix")).toThrow();
  });
});

describe("applyCount", () => {
  it("registra a diferença do inventário", () => {
    const r = applyCount(seedParts, "p1", 7);
    expect(r.parts.find((p) => p.id === "p1")!.stock).toBe(7);
    expect(r.movement).toMatchObject({ delta: -1, reason: "inventario" });
  });
  it("sem diferença não gera movimentação", () => {
    expect(applyCount(seedParts, "p1", 8).movement).toBeUndefined();
  });
  it("rejeita contagem inválida", () => {
    expect(() => applyCount(seedParts, "p1", -1)).toThrow();
    expect(() => applyCount(seedParts, "p1", 1.5)).toThrow();
  });
});

describe("marginPct", () => {
  it("calcula a margem sobre o preço", () => {
    expect(marginPct(100, 69)).toBe(31);
  });
});