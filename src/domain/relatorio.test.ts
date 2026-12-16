import { describe, expect, it } from "vitest";
import { entre, faixa, horaDePico, maisVendidas, porPagamento, resumo, variacao } from "./relatorio";
import type { Sale } from "./types";

const venda = (at: string, total: number, payment: Sale["payment"] = "pix", custo = 5): Sale => ({
  id: at, at: new Date(at).toISOString(), payment, total,
  lines: [{ partId: "p1", qty: 1, unitPrice: total, unitCost: custo }],
});
const quarta = new Date(2026, 11, 16, 12, 0); // quarta-feira, 16/12/2026

describe("relatório de vendas", () => {
  it("define hoje, semana (desde segunda) e mês", () => {
    expect(faixa("dia", quarta).de.getDate()).toBe(16);
    expect(faixa("semana", quarta).de.getDate()).toBe(14);
    expect(faixa("mes", quarta).de.getDate()).toBe(1);
  });
  it("filtra pelo período e soma a venda bruta e o lucro", () => {
    const vendas = [venda("2026-12-16T09:00:00", 50), venda("2026-12-15T09:00:00", 30), venda("2026-12-02T09:00:00", 20)];
    const f = faixa("semana", quarta);
    const r = resumo(entre(vendas, f.de, f.ate));
    expect(r).toMatchObject({ bruto: 80, qtd: 2, ticket: 40, lucro: 70 });
    expect(resumo(entre(vendas, faixa("mes", quarta).de, quarta)).bruto).toBe(100);
  });
  it("compara com o período anterior", () => {
    expect(variacao(120, 100)).toBe(20);
    expect(variacao(10, 0)).toBeNull();
  });
  it("separa por pagamento, peça e horário", () => {
    const v = [venda("2026-12-16T10:00:00", 40, "dinheiro"), venda("2026-12-16T10:30:00", 60, "pix")];
    expect(porPagamento(v)).toEqual({ dinheiro: 40, pix: 60, cartao: 0 });
    expect(maisVendidas(v)).toEqual([["p1", 2]]);
    expect(horaDePico(v)).toBe(10);
  });
});
