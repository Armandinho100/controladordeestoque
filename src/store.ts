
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
}

export interface UpdatePartInput {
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
}

const KEY = "autopecas:v1";

let seq = 0;
const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${(seq++).toString(36)}`;

function initial(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as AppState;
  } catch {
    /* armazenamento indisponível: começa do zero */
  }
  return { parts: [], cart: {}, sales: [], movements: [] };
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
  (data) => commit({ ...data, cart: state.cart }),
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

  finalizeSale(payment: PaymentMethod, prices?: Record<string, number>): Sale {
    const r = completeSale(state.parts, state.cart, payment, new Date(), prices);

    commit({
      parts: r.parts,
      cart: {},
      sales: [r.sale, ...state.sales],
      movements: [...r.movements, ...state.movements],
    });

    enqueue(upsert("sales", [saleRow(r.sale)]), upsert("movements", r.movements.map(movementRow)));

    return r.sale;
  },

  cancelSale(saleId: string): Sale {
    const sale = state.sales.find((s) => s.id === saleId);
    if (!sale) throw new Error("Venda não encontrada");

    const returnedByPart = new Map<string, number>();

    for (const line of sale.lines) {
      returnedByPart.set(line.partId, (returnedByPart.get(line.partId) ?? 0) + line.qty);
    }

    const nextParts = state.parts.map((p) => {
      const addQty = returnedByPart.get(p.id) ?? 0;
      return addQty > 0 ? { ...p, stock: p.stock + addQty } : p;
    });

    const at = new Date().toISOString();

    const cancelMovements: Movement[] = sale.lines.map((line) => ({
      id: uid("m"),
      at,
      partId: line.partId,
      delta: line.qty,
      reason: "entrada",
      ref: `estorno:${sale.id}`,
    }));

    commit({
      ...state,
      parts: nextParts,
      sales: state.sales.filter((s) => s.id !== saleId),
      movements: [...cancelMovements, ...state.movements],
    });

    enqueue(upsert("movements", cancelMovements.map(movementRow)), remove("sales", sale.id));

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
      applications: appText
        ? [{ make: appText, model: "", yearFrom: 1990, yearTo: 2030 }]
        : [],
      equivalentIds: [],
      imageUrl: input.imageUrl ?? undefined,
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
      name: cleanName,
      sku: (input.sku.trim() || current.sku).toUpperCase(),
      brand: input.brand.trim() || "Genérica",
      shelf: (input.shelf.trim() || current.shelf).toUpperCase(),
      cost: input.cost,
      price: input.price,
      stock: input.stock,
      minStock: Math.max(0, Math.floor(input.minStock)),
      applications: appText
        ? [{ make: appText, model: "", yearFrom: 1990, yearTo: 2030 }]
        : current.applications,
    };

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

  deletePart(partId: string) {
    const nextCart = { ...state.cart };
    delete nextCart[partId];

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
    };

    commit(next);
    fullUpload(next);
  },

  clearCatalog() {
    commit({ parts: [], cart: {}, sales: [], movements: [] });
    enqueue(remove("movements"), remove("sales"), remove("parts"));
  },

  resetDemo() {
    commit({ parts: seedParts, cart: {}, sales: [], movements: [] });
    enqueue(remove("movements"), remove("sales"), remove("parts"));
    fullUpload({ parts: seedParts, sales: [], movements: [] });
  },
};
