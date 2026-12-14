import { useSyncExternalStore } from "react";
import { seedParts } from "./domain/seed";
import { applyCount, completeSale } from "./domain/stock";
import type { Movement, Part, PaymentMethod, Sale } from "./domain/types";

export interface AppState {
  parts: Part[];
  cart: Record<string, number>;
  sales: Sale[];
  movements: Movement[];
}

const KEY = "autopecas:v1";

function initial(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as AppState;
  } catch {
    /* armazenamento indisponível: começa do zero */
  }
  return { parts: seedParts, cart: {}, sales: [], movements: [] };
}

let state: AppState = initial();
const listeners = new Set<() => void>();

function commit(next: AppState) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* sem espaço ou bloqueado: segue só em memória */
  }
  listeners.forEach((l) => l());
}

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
    if (inCart >= part.stock) return; // não deixa vender mais do que existe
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
  /** Devolve a venda, ou lança InsufficientStockError sem mudar nada. */
  finalizeSale(payment: PaymentMethod): Sale {
    const r = completeSale(state.parts, state.cart, payment);
    commit({
      parts: r.parts,
      cart: {},
      sales: [r.sale, ...state.sales],
      movements: [...r.movements, ...state.movements],
    });
    return r.sale;
  },
  recordCount(partId: string, counted: number) {
    const r = applyCount(state.parts, partId, counted);
    commit({ ...state, parts: r.parts, movements: r.movement ? [r.movement, ...state.movements] : state.movements });
  },
  resetDemo() {
    commit({ parts: seedParts, cart: {}, sales: [], movements: [] });
  },
};
