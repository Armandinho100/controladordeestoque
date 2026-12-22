export interface Vehicle {
  make: string;
  model: string;
  /** Motor ou versão, ex.: "1.0". */
  engine?: string;
  yearFrom: number;
  yearTo: number;
}

export interface Part {
  id: string;
  /** Código interno da loja. */
  sku: string;
  name: string;
  brand: string;
  /** Códigos OEM e de fabricante equivalentes. */
  oem: string[];
  barcode?: string;
  /** URL pública da foto do produto no Supabase Storage. */
  imageUrl?: string;
  /** Local físico, ex.: "C3-P2". */
  shelf: string;
  cost: number;
  price: number;
  /** null/undefined herda a alíquota padrão da loja; número sobrescreve. */
  taxRate?: number | null;
  stock: number;
  /** Abaixo ou igual a este saldo o item aparece como "baixo". */
  minStock: number;
  applications: Vehicle[];
  /** Peças que podem substituir esta quando faltar. */
  equivalentIds: string[];
}

export type StockLevel = "ok" | "low" | "out";

export type PaymentMethod = "dinheiro" | "pix" | "cartao";

export interface SaleLine {
  partId: string;
  qty: number;
  unitPrice: number;
  unitCost: number;
  taxRate?: number;
  estimatedTax?: number;
}

export interface Sale {
  id: string;
  at: string;
  payment: PaymentMethod;
  lines: SaleLine[];
  total: number;
  estimatedTax?: number;
  netProfit?: number;
  /** Situação preservada no histórico; ausente em vendas antigas equivale a concluída. */
  status?: "concluida" | "cancelada";
}

export interface Movement {
  id: string;
  at: string;
  partId: string;
  /** Negativo = saída, positivo = entrada. */
  delta: number;
  reason: "venda" | "entrada" | "inventario";
  ref?: string;
}