import type { PaymentMethod, Sale } from "./types";
import { round2 } from "./stock";

export type Periodo = "dia" | "semana" | "mes";
export interface Faixa { de: Date; ate: Date; anteriorDe: Date; anteriorAte: Date }

/** Hoje, semana (de segunda até agora) ou mês (do dia 1 até agora), com o período anterior equivalente. */
export function faixa(periodo: Periodo, agora = new Date()): Faixa {
  const de = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  if (periodo === "semana") de.setDate(de.getDate() - ((de.getDay() + 6) % 7));
  if (periodo === "mes") de.setDate(1);
  const anteriorDe = new Date(de);
  if (periodo === "dia") anteriorDe.setDate(anteriorDe.getDate() - 1);
  if (periodo === "semana") anteriorDe.setDate(anteriorDe.getDate() - 7);
  if (periodo === "mes") anteriorDe.setMonth(anteriorDe.getMonth() - 1);
  return { de, ate: agora, anteriorDe, anteriorAte: new Date(anteriorDe.getTime() + (agora.getTime() - de.getTime())) };
}

const concluidas = (vendas: Sale[]) => vendas.filter((s) => s.status !== "cancelada");

export const entre = (vendas: Sale[], de: Date, ate: Date) =>
  concluidas(vendas).filter((s) => {
    const t = new Date(s.at).getTime();
    return t >= de.getTime() && t <= ate.getTime();
  });

export function resumo(vendas: Sale[]) {
  vendas = concluidas(vendas);
  const bruto = round2(vendas.reduce((t, s) => t + s.total, 0));
  const lucro = round2(
    vendas.reduce((t, s) => t + s.lines.reduce((u, l) => u + (l.unitPrice - l.unitCost) * l.qty - (l.estimatedTax ?? 0), 0), 0),
  );
  return { bruto, qtd: vendas.length, ticket: vendas.length ? round2(bruto / vendas.length) : 0, lucro, margem: bruto ? lucro / bruto : 0 };
}

/** Variação em % sobre o período anterior; null quando não há base de comparação. */
export const variacao = (atual: number, anterior: number) => (anterior > 0 ? ((atual - anterior) / anterior) * 100 : null);

export function porPagamento(vendas: Sale[]): Record<PaymentMethod, number> {
  vendas = concluidas(vendas);
  const r: Record<PaymentMethod, number> = { dinheiro: 0, pix: 0, cartao: 0 };
  vendas.forEach((s) => { r[s.payment] = round2(r[s.payment] + s.total); });
  return r;
}

export function maisVendidas(vendas: Sale[], limite = 5): [string, number][] {
  vendas = concluidas(vendas);
  const m = new Map<string, number>();
  vendas.forEach((s) => s.lines.forEach((l) => m.set(l.partId, (m.get(l.partId) ?? 0) + l.qty)));
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, limite);
}

/** Hora do dia (0–23) com mais faturamento. */
export function horaDePico(vendas: Sale[]): number | null {
  vendas = concluidas(vendas);
  const h = new Array<number>(24).fill(0);
  vendas.forEach((s) => { h[new Date(s.at).getHours()] += s.total; });
  const max = Math.max(...h);
  return max > 0 ? h.indexOf(max) : null;
}

/** Barras do gráfico: por hora no dia, por dia na semana e no mês. */
export function barras(vendas: Sale[], periodo: Periodo, f: Faixa): { rotulo: string; total: number }[] {
  vendas = concluidas(vendas);
  if (periodo === "dia") {
    const h = new Array<number>(24).fill(0);
    vendas.forEach((s) => { h[new Date(s.at).getHours()] += s.total; });
    const usadas = h.map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0);
    const ini = Math.min(8, ...usadas), fim = Math.max(Math.min(18, f.ate.getHours()), ...usadas);
    return Array.from({ length: fim - ini + 1 }, (_, k) => ({ rotulo: `${ini + k}h`, total: h[ini + k] }));
  }
  const dias: { rotulo: string; total: number }[] = [];
  for (const d = new Date(f.de); d <= f.ate; d.setDate(d.getDate() + 1)) {
    const total = vendas.filter((s) => new Date(s.at).toDateString() === d.toDateString()).reduce((t, s) => t + s.total, 0);
    dias.push({ rotulo: periodo === "semana" ? d.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "") : String(d.getDate()), total });
  }
  return dias;
}