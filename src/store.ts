import { lerAplicacoes } from "./domain/aplicacoes";
import { marcarFoto } from "./data/fotos";
import { useSyncExternalStore } from "react";
import { seedParts } from "./domain/seed";
import { applyCount, completeSale } from "./domain/stock";
import type { Movement, Part, PaymentMethod, Sale } from "./domain/types";
import { configureSync, enqueue, fullUpload, movementRow, partRow, remove, saleRow, upsert } from "./data/sync";

export interface AppState {
  parts: Part[];
  cart: Record<string, number>;
  sales: Sale[];
  movements: Movement[];
  taxRate: number;
}

export interface NewPartInput {
  name: string;
  sku?: string;
  brand?: string;
  barcode?: string;
  oem?: string[];
  shelf?: string;
  cost: number;
  price: number;
  stock: number;
  minStock?: number;
  applicationText?: string;
  imageUrl?: string | null;
  taxRate?: number | null;
}

export interface UpdatePartInput {
  stockBase?: number; // saldo que a tela mostrava ao abrir
  name: string;
  sku: string;
  brand: string;
  shelf: string;
  cost: number;
  price: number;
  stock: number;
  minStock: number;
  applicationText?: string;
  imageUrl?: string | null;
  taxRate?: number | null;
}

const KEY = "autopecas:v1";

let seq = 0;
const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${(seq++).toString(36)}`;

function initial(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppState>;
      return {
        parts: Array.isArray(parsed.parts) ? parsed.parts : [],
        cart: parsed.cart && typeof parsed.cart === "object" ? parsed.cart : {},
        sales: Array.isArray(parsed.sales) ? parsed.sales : [],
        movements: Array.isArray(parsed.movements) ? parsed.movements : [],
        taxRate: Number.isFinite(parsed.taxRate) ? Math.min(100, Math.max(0, Number(parsed.taxRate))) : 0,
      };
    }
  } catch {
    /* armazenamento indisponível: começa do zero */
  }
  return { parts: [], cart: {}, sales: [], movements: [], taxRate: 0 };
}

let state: AppState = initial();
const listeners = new Set<() => void>();

function saveLocal(next: AppState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* sem espaço ou bloqueado: segue só em memória */
  }
}

function commit(next: AppState) {
  state = next;
  saveLocal(state);
  listeners.forEach((l) => l());
}

configureSync(
  () => state,
  (data) => commit({ ...data, cart: state.cart, taxRate: state.taxRate }),
);

export const getState = () => state;

export const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useAppState = () => useSyncExternalStore(subscribe, getState);

export const actions = {
  addToCart(partId: string) {
    const part = state.parts.find((p) => p.id === partId);
    if (!part) return;

    const inCart = state.cart[partId] ?? 0;
    if (inCart >= part.stock) return;

    commit({ ...state, cart: { ...state.cart, [partId]: inCart + 1 } });
  },

  decFromCart(partId: string) {
    const qty = (state.cart[partId] ?? 0) - 1;
    const cart = { ...state.cart };

    if (qty <= 0) delete cart[partId];
    else cart[partId] = qty;

    commit({ ...state, cart });
  },

  clearCart() {
    commit({ ...state, cart: {} });
  },

  setTaxRate(value: number) {
    if (!Number.isFinite(value) || value < 0 || value > 100) throw new Error("A alíquota deve ficar entre 0% e 100%.");
    commit({ ...state, taxRate: Math.round(value * 100) / 100 });
  },

  finalizeSale(payment: PaymentMethod, prices?: Record<string, number>): Sale {
    const r = completeSale(state.parts, state.cart, payment, new Date(), prices, state.taxRate);

    commit({
      parts: r.parts,
      cart: {},
      sales: [r.sale, ...state.sales],
      movements: [...r.movements, ...state.movements],
      taxRate: state.taxRate,
    });

    // Primeiro confirma a baixa de estoque no banco; só depois grava a venda.
    // Se o banco rejeitar a baixa por concorrência, a venda não fica registrada na nuvem.
    enqueue(upsert("movements", r.movements.map(movementRow)), upsert("sales", [saleRow(r.sale)]));

    return r.sale;
  },

  cancelSale(saleId: string): Sale {
    const sale = state.sales.find((s) => s.id === saleId);
    if (!sale) throw new Error("Venda não encontrada");
    if (sale.status === "cancelada") throw new Error("Esta venda já foi cancelada");

    const returnedByPart = new Map<string, number>();

    for (const line of sale.lines) {
      returnedByPart.set(line.partId, (returnedByPart.get(line.partId) ?? 0) + line.qty);
    }

    const nextParts = state.parts.map((p) => {
      const addQty = returnedByPart.get(p.id) ?? 0;
      return addQty > 0 ? { ...p, stock: p.stock + addQty } : p;
    });

    const at = new Date().toISOString();

    const cancelMovements: Movement[] = sale.lines.map((line, i) => ({
      // id fixo: se dois aparelhos cancelarem a mesma venda, o banco grava o estorno uma vez só
      id: `estorno_${sale.id}_${i}`,
      at,
      partId: line.partId,
      delta: line.qty,
      reason: "entrada",
      ref: `estorno:${sale.id}`,
    }));

    commit({
      ...state,
      parts: nextParts,
      sales: state.sales.map((s) => s.id === saleId ? { ...s, status: "cancelada" as const } : s),
      movements: [...cancelMovements, ...state.movements],
    });

    // Primeiro registra o estorno; depois persiste o status cancelado.
    enqueue(upsert("movements", cancelMovements.map(movementRow)), upsert("sales", [saleRow({ ...sale, status: "cancelada" })]));

    return sale;
  },

  recordCount(partId: string, counted: number) {
    const r = applyCount(state.parts, partId, counted);

    commit({
      ...state,
      parts: r.parts,
      movements: r.movement ? [r.movement, ...state.movements] : state.movements,
    });

    if (r.movement) enqueue(upsert("movements", [movementRow(r.movement)]));
  },

  addPart(input: NewPartInput): Part {
    const cleanName = input.name.trim();

    if (!cleanName) throw new Error("Informe o nome da peça");

    if (input.price < 0 || input.cost < 0 || !Number.isInteger(input.stock) || input.stock < 0) {
      throw new Error("Valores ou quantidade inválidos");
    }

    const id = uid("p");
    const sku = (input.sku?.trim() || `PEC-${state.parts.length + 101}`).toUpperCase();
    const minStock = input.minStock !== undefined && input.minStock >= 0 ? Math.floor(input.minStock) : 2;
    const appText = input.applicationText?.trim();

    const newPart: Part = {
      id,
      sku,
      name: cleanName,
      brand: input.brand?.trim() || "Genérica",
      oem: (input.oem ?? []).filter(Boolean),
      barcode: input.barcode?.trim() || undefined,
      shelf: input.shelf?.trim().toUpperCase() || "A1",
      cost: input.cost,
      price: input.price,
      stock: input.stock,
      minStock,
      applications: appText ? lerAplicacoes(appText) : [],
      equivalentIds: [],
      imageUrl: input.imageUrl ?? undefined,
      taxRate: input.taxRate == null ? null : input.taxRate,
    };

    const entryMovement: Movement | undefined =
      input.stock > 0
        ? {
            id: uid("m"),
            at: new Date().toISOString(),
            partId: id,
            delta: input.stock,
            reason: "entrada",
          }
        : undefined;

    const nextMovements = entryMovement
      ? [entryMovement, ...state.movements]
      : state.movements;

    commit({
      ...state,
      parts: [newPart, ...state.parts],
      movements: nextMovements,
    });

    enqueue(
      upsert("parts", [partRow(newPart)]),
      upsert("movements", entryMovement ? [movementRow(entryMovement)] : []),
    );

    return newPart;
  },

  updatePart(partId: string, input: UpdatePartInput): Part {
    const current = state.parts.find((s) => s.id === partId);
    if (!current) throw new Error("Peça não encontrada");

    const cleanName = input.name.trim();

    if (!cleanName) throw new Error("Informe o nome da peça");

    if (input.price < 0 || input.cost < 0 || !Number.isInteger(input.stock) || input.stock < 0) {
      throw new Error("Valores ou quantidade inválidos");
    }

    const appText = input.applicationText?.trim();

    const updated: Part = {
      ...current,
      imageUrl: input.imageUrl === undefined ? current.imageUrl : (input.imageUrl ?? undefined),
      taxRate: input.taxRate === undefined ? current.taxRate : input.taxRate,
      name: cleanName,
      sku: (input.sku.trim() || current.sku).toUpperCase(),
      brand: input.brand.trim() || "Genérica",
      shelf: (input.shelf.trim() || current.shelf).toUpperCase(),
      cost: input.cost,
      price: input.price,
      // aplica só o que o usuário mudou, sem desfazer vendas feitas enquanto a tela estava aberta
      stock: Math.max(0, current.stock + input.stock - (input.stockBase ?? current.stock)),
      minStock: Math.max(0, Math.floor(input.minStock)),
      applications: appText === undefined ? current.applications : lerAplicacoes(appText),
    };

    if (current.imageUrl !== updated.imageUrl) marcarFoto(current.imageUrl);

    const nextCart = { ...state.cart };

    if (nextCart[partId] && nextCart[partId] > updated.stock) {
      if (updated.stock === 0) delete nextCart[partId];
      else nextCart[partId] = updated.stock;
    }

    // mudança de saldo na edição vira um ajuste registrado
    const delta = updated.stock - current.stock;

    const adjust: Movement[] = delta
      ? [{ id: uid("m"), at: new Date().toISOString(), partId, delta, reason: "inventario" }]
      : [];

    commit({
      ...state,
      parts: state.parts.map((p) => (p.id === partId ? updated : p)),
      cart: nextCart,
      movements: [...adjust, ...state.movements],
    });

    enqueue(
      upsert("parts", [partRow(updated)]),
      upsert("movements", adjust.map(movementRow)),
    );

    return updated;
  },

  /** Vínculo nos dois sentidos: se A substitui B, B também substitui A. */
  definirEquivalentes(partId: string, ids: string[]) {
    const mudadas: Part[] = [];
    const parts = state.parts.map((p) => {
      const atual = p.equivalentIds ?? [];
      const novo = p.id === partId ? ids
        : ids.includes(p.id) ? [...new Set([...atual, partId])]
          : atual.filter((id) => id !== partId);
      if (novo.join() === atual.join()) return p;
      const mudada = { ...p, equivalentIds: novo };
      mudadas.push(mudada);
      return mudada;
    });
    if (mudadas.length === 0) return;
    commit({ ...state, parts });
    enqueue(upsert("parts", mudadas.map((p) => partRow(p))));
  },

  deletePart(partId: string) {
    const hasMovement = state.movements.some((m) => m.partId === partId);
    const hasSale = state.sales.some((sale) => sale.lines.some((line) => line.partId === partId));
    if (hasMovement || hasSale) {
      throw new Error("Esta peça possui histórico de estoque ou vendas. Para preservar os registros, ela não pode ser excluída.");
    }

    const nextCart = { ...state.cart };
    delete nextCart[partId];

    marcarFoto(state.parts.find((p) => p.id === partId)?.imageUrl);

    commit({
      ...state,
      parts: state.parts.filter((p) => p.id !== partId),
      cart: nextCart,
    });

    enqueue(remove("parts", partId));
  },

  addStockEntry(partId: string, qty: number, newPrice?: number) {
    const part = state.parts.find((p) => p.id === partId);
    if (!part) throw new Error("Peça não encontrada");

    if (!Number.isInteger(qty) || qty <= 0) {
      throw new Error("Quantidade de entrada deve ser maior que zero");
    }

    let updatedTarget: Part | undefined;

    const updatedParts = state.parts.map((p) => {
      if (p.id !== partId) return p;

      updatedTarget = {
        ...p,
        stock: p.stock + qty,
        price: typeof newPrice === "number" && newPrice > 0 ? newPrice : p.price,
      };

      return updatedTarget;
    });

    const mov: Movement = {
      id: uid("m"),
      at: new Date().toISOString(),
      partId,
      delta: qty,
      reason: "entrada",
    };

    commit({
      ...state,
      parts: updatedParts,
      movements: [mov, ...state.movements],
    });

    if (updatedTarget) {
      enqueue(
        upsert("parts", [partRow(updatedTarget)]),
        upsert("movements", [movementRow(mov)]),
      );
    }
  },

  importBackup(rawJson: string) {
    const parsed = JSON.parse(rawJson) as Partial<AppState>;

    if (!Array.isArray(parsed.parts)) {
      throw new Error("Arquivo de backup inválido: lista de peças ausente.");
    }

    const next: AppState = {
      parts: parsed.parts,
      cart: typeof parsed.cart === "object" && parsed.cart !== null ? parsed.cart : {},
      sales: Array.isArray(parsed.sales) ? parsed.sales : [],
      movements: Array.isArray(parsed.movements) ? parsed.movements : [],
      taxRate: Number.isFinite(parsed.taxRate) ? Math.min(100, Math.max(0, Number(parsed.taxRate))) : state.taxRate,
    };

    commit(next);
    fullUpload(next);
  },

  clearCatalog() {
    commit({ parts: [], cart: {}, sales: [], movements: [], taxRate: state.taxRate });
    enqueue(remove("movements"), remove("sales"), remove("parts"));
  },

  resetDemo() {
    commit({ parts: seedParts, cart: {}, sales: [], movements: [], taxRate: state.taxRate });
    enqueue(remove("movements"), remove("sales"), remove("parts"));
    fullUpload({ parts: seedParts, sales: [], movements: [] });
  },
};
