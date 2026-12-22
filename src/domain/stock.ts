import type { Movement, Part, PaymentMethod, Sale, SaleLine, StockLevel } from "./types";

export function stockLevel(part: Pick<Part, "stock" | "minStock">): StockLevel {
  if (part.stock <= 0) return "out";
  if (part.stock <= part.minStock) return "low";
  return "ok";
}

export class InsufficientStockError extends Error {
  constructor(
    public readonly partId: string,
    public readonly wanted: number,
    public readonly available: number,
  ) {
    super(`Saldo insuficiente (${available} un. disponíveis, ${wanted} pedidas)`);
    this.name = "InsufficientStockError";
  }
}

let counter = 0;
const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${(counter++).toString(36)}`;

export interface SaleResult {
  parts: Part[];
  sale: Sale;
  movements: Movement[];
}

/**
 * Fecha uma venda: valida o saldo de todas as linhas antes de baixar qualquer uma
 * (tudo ou nada) e devolve o novo estoque, a venda e as movimentações.
 */
export function completeSale(
  parts: Part[],
  cart: Record<string, number>,
  payment: PaymentMethod,
  now: Date = new Date(),
  prices: Record<string, number> = {},
  defaultTaxRate = 0,
): SaleResult {
  const entries = Object.entries(cart).filter(([, qty]) => qty > 0);
  if (entries.length === 0) throw new Error("Venda sem itens");

  const byId = new Map(parts.map((p) => [p.id, p]));
  const lines: SaleLine[] = [];
  for (const [partId, qty] of entries) {
    const part = byId.get(partId);
    if (!part) throw new Error(`Peça não encontrada: ${partId}`);
    if (!Number.isInteger(qty) || qty <= 0) throw new Error(`Quantidade inválida para ${part.name}`);
    if (part.stock < qty) throw new InsufficientStockError(partId, qty, part.stock);
    const unitPrice = prices[partId] ?? part.price;
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) throw new Error(`Preço inválido para ${part.name}`);
    const taxRate = part.taxRate == null ? defaultTaxRate : part.taxRate;
    if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) throw new Error(`Alíquota inválida para ${part.name}`);
    lines.push({ partId, qty, unitPrice: round2(unitPrice), unitCost: part.cost, taxRate, estimatedTax: round2(unitPrice * qty * taxRate / 100) });
  }

  const saleId = uid("v");
  const at = now.toISOString();
  const movements: Movement[] = lines.map((l) => ({
    id: uid("m"),
    at,
    partId: l.partId,
    delta: -l.qty,
    reason: "venda",
    ref: saleId,
  }));
  const sold = new Map(lines.map((l) => [l.partId, l.qty]));
  const next = parts.map((p) => (sold.has(p.id) ? { ...p, stock: p.stock - (sold.get(p.id) as number) } : p));
  const total = round2(lines.reduce((s, l) => s + l.unitPrice * l.qty, 0));
  const estimatedTax = round2(lines.reduce((s, l) => s + (l.estimatedTax ?? 0), 0));
  const netProfit = round2(lines.reduce((s, l) => s + (l.unitPrice - l.unitCost) * l.qty - (l.estimatedTax ?? 0), 0));

  return { parts: next, sale: { id: saleId, at, payment, lines, total, estimatedTax, netProfit, status: "concluida" }, movements };
}

/** Ajuste de inventário: o saldo contado vira o saldo do sistema. */
export function applyCount(
  parts: Part[],
  partId: string,
  counted: number,
  now: Date = new Date(),
): { parts: Part[]; movement?: Movement } {
  const part = parts.find((p) => p.id === partId);
  if (!part) throw new Error(`Peça não encontrada: ${partId}`);
  if (!Number.isInteger(counted) || counted < 0) throw new Error("Contagem inválida");
  const delta = counted - part.stock;
  if (delta === 0) return { parts };
  return {
    parts: parts.map((p) => (p.id === partId ? { ...p, stock: counted } : p)),
    movement: { id: uid("m"), at: now.toISOString(), partId, delta, reason: "inventario" },
  };
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

export const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Margem sobre o preço de venda, em %. */
export function marginPct(price: number, cost: number): number {
  return price <= 0 ? 0 : round2(((price - cost) / price) * 100);
}