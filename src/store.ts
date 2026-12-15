import { useSyncExternalStore } from "react";
import { seedParts } from "./domain/seed";
import { applyCount, completeSale } from "./domain/stock";
import type { Movement, Part, PaymentMethod, Sale } from "./domain/types";
import { supabase, supabaseEnabled } from "./supabase";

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

type PartRow = {
  id: string;
  sku: string;
  name: string;
  brand: string;
  oem: Part["oem"] | null;
  barcode: string | null;
  shelf: string;
  cost: number | string;
  price: number | string;
  stock: number;
  min_stock: number;
  applications: Part["applications"] | null;
  equivalent_ids: Part["equivalentIds"] | null;
};

type SaleRow = {
  id: string;
  at: string;
  payment: PaymentMethod;
  lines: Sale["lines"] | null;
  total: number | string;
};

type MovementRow = {
  id: string;
  at: string;
  part_id: string;
  delta: number;
  reason: Movement["reason"];
  ref: string | null;
};

function toPartRow(p: Part) {
  return {
    id: p.id,
    sku: p.sku,
    name: p.name,
    brand: p.brand,
    oem: p.oem ?? [],
    barcode: p.barcode ?? null,
    shelf: p.shelf,
    cost: p.cost,
    price: p.price,
    stock: p.stock,
    min_stock: p.minStock,
    applications: p.applications ?? [],
    equivalent_ids: p.equivalentIds ?? [],
    updated_at: new Date().toISOString(),
  };
}

function fromPartRow(r: PartRow): Part {
  return {
    id: r.id,
    sku: r.sku,
    name: r.name,
    brand: r.brand,
    oem: Array.isArray(r.oem) ? r.oem : [],
    barcode: r.barcode ?? undefined,
    shelf: r.shelf,
    cost: Number(r.cost) || 0,
    price: Number(r.price) || 0,
    stock: Number(r.stock) || 0,
    minStock: Number(r.min_stock) || 0,
    applications: Array.isArray(r.applications) ? r.applications : [],
    equivalentIds: Array.isArray(r.equivalent_ids) ? r.equivalent_ids : [],
  };
}

function toSaleRow(s: Sale) {
  return {
    id: s.id,
    at: s.at,
    payment: s.payment,
    lines: s.lines,
    total: s.total,
  };
}

function fromSaleRow(r: SaleRow): Sale {
  return {
    id: r.id,
    at: r.at,
    payment: r.payment,
    lines: Array.isArray(r.lines) ? r.lines : [],
    total: Number(r.total) || 0,
  };
}

function toMovementRow(m: Movement) {
  return {
    id: m.id,
    at: m.at,
    part_id: m.partId,
    delta: m.delta,
    reason: m.reason,
    ref: m.ref ?? null,
  };
}

function fromMovementRow(r: MovementRow): Movement {
  return {
    id: r.id,
    at: r.at,
    partId: r.part_id,
    delta: Number(r.delta) || 0,
    reason: r.reason,
    ref: r.ref ?? undefined,
  };
}

async function syncUpsertParts(parts: Part[]) {
  if (!supabaseEnabled || !supabase || parts.length === 0) return;
  const { error } = await supabase.from("parts").upsert(parts.map(toPartRow), { onConflict: "id" });
  if (error) console.error("Erro ao sincronizar peças no Supabase:", error.message);
}

async function syncDeletePart(partId: string) {
  if (!supabaseEnabled || !supabase) return;
  const { error } = await supabase.from("parts").delete().eq("id", partId);
  if (error) console.error("Erro ao excluir peça no Supabase:", error.message);
}

async function syncSaleCreated(sale: Sale, movements: Movement[], parts: Part[]) {
  if (!supabaseEnabled || !supabase) return;
  await Promise.all([
    supabase.from("sales").upsert(toSaleRow(sale), { onConflict: "id" }),
    movements.length > 0 ? supabase.from("movements").upsert(movements.map(toMovementRow), { onConflict: "id" }) : Promise.resolve(),
    parts.length > 0 ? supabase.from("parts").upsert(parts.map(toPartRow), { onConflict: "id" }) : Promise.resolve(),
  ]);
}

async function syncSaleCanceled(saleId: string, cancelMovements: Movement[], parts: Part[]) {
  if (!supabaseEnabled || !supabase) return;
  await Promise.all([
    supabase.from("sales").delete().eq("id", saleId),
    cancelMovements.length > 0
      ? supabase.from("movements").upsert(cancelMovements.map(toMovementRow), { onConflict: "id" })
      : Promise.resolve(),
    parts.length > 0 ? supabase.from("parts").upsert(parts.map(toPartRow), { onConflict: "id" }) : Promise.resolve(),
  ]);
}

async function syncMovementAndPart(part: Part, movement?: Movement) {
  if (!supabaseEnabled || !supabase) return;
  await Promise.all([
    supabase.from("parts").upsert(toPartRow(part), { onConflict: "id" }),
    movement ? supabase.from("movements").upsert(toMovementRow(movement), { onConflict: "id" }) : Promise.resolve(),
  ]);
}

async function syncClearAll() {
  if (!supabaseEnabled || !supabase) return;
  await Promise.all([
    supabase.from("movements").delete().neq("id", ""),
    supabase.from("sales").delete().neq("id", ""),
    supabase.from("parts").delete().neq("id", ""),
  ]);
}

export async function pullFromCloud(): Promise<boolean> {
  if (!supabaseEnabled || !supabase) return false;
  try {
    const [partsRes, salesRes, movRes] = await Promise.all([
      supabase.from("parts").select("*").order("name", { ascending: true }),
      supabase.from("sales").select("*").order("at", { ascending: false }),
      supabase.from("movements").select("*").order("at", { ascending: false }),
    ]);

    if (partsRes.error || salesRes.error || movRes.error) return false;

    const cloudParts = (partsRes.data as PartRow[] | null)?.map(fromPartRow) ?? [];
    const cloudSales = (salesRes.data as SaleRow[] | null)?.map(fromSaleRow) ?? [];
    const cloudMovements = (movRes.data as MovementRow[] | null)?.map(fromMovementRow) ?? [];

    if (cloudParts.length > 0 || cloudSales.length > 0 || cloudMovements.length > 0) {
      commit({
        parts: cloudParts,
        cart: state.cart,
        sales: cloudSales,
        movements: cloudMovements,
      });
      return true;
    }

    if (state.parts.length > 0) {
      await syncUpsertParts(state.parts);
    }
    if (state.sales.length > 0) {
      await supabase.from("sales").upsert(state.sales.map(toSaleRow), { onConflict: "id" });
    }
    if (state.movements.length > 0) {
      await supabase.from("movements").upsert(state.movements.map(toMovementRow), { onConflict: "id" });
    }
    return true;
  } catch {
    return false;
  }
}

if (typeof window !== "undefined" && supabaseEnabled && supabase) {
  supabase.auth.onAuthStateChange((_event, session) => {
    if (session) {
      void pullFromCloud();
    }
  });

  window.addEventListener("focus", () => {
    void pullFromCloud();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      void pullFromCloud();
    }
  });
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
  finalizeSale(payment: PaymentMethod): Sale {
    const r = completeSale(state.parts, state.cart, payment);
    commit({
      parts: r.parts,
      cart: {},
      sales: [r.sale, ...state.sales],
      movements: [...r.movements, ...state.movements],
    });
    const touchedParts = r.parts.filter((p) => r.sale.lines.some((l) => l.partId === p.id));
    void syncSaleCreated(r.sale, r.movements, touchedParts);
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

    const touchedParts = nextParts.filter((p) => returnedByPart.has(p.id));
    void syncSaleCanceled(sale.id, cancelMovements, touchedParts);

    return sale;
  },
  recordCount(partId: string, counted: number) {
    const r = applyCount(state.parts, partId, counted);
    commit({ ...state, parts: r.parts, movements: r.movement ? [r.movement, ...state.movements] : state.movements });
    const updatedPart = r.parts.find((p) => p.id === partId);
    if (updatedPart) {
      void syncMovementAndPart(updatedPart, r.movement);
    }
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
      applications: appText ? [{ make: appText, model: "", yearFrom: 1990, yearTo: 2030 }] : [],
      equivalentIds: [],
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

    const nextMovements = entryMovement ? [entryMovement, ...state.movements] : state.movements;

    commit({
      ...state,
      parts: [newPart, ...state.parts],
      movements: nextMovements,
    });

    void syncMovementAndPart(newPart, entryMovement);
    return newPart;
  },
  updatePart(partId: string, input: UpdatePartInput): Part {
    const current = state.parts.find((p) => p.id === partId);
    if (!current) throw new Error("Peça não encontrada");
    const cleanName = input.name.trim();
    if (!cleanName) throw new Error("Informe o nome da peça");
    if (input.price < 0 || input.cost < 0 || !Number.isInteger(input.stock) || input.stock < 0) {
      throw new Error("Valores ou quantidade inválidos");
    }

    const appText = input.applicationText?.trim();
    const updated: Part = {
      ...current,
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

    commit({
      ...state,
      parts: state.parts.map((p) => (p.id === partId ? updated : p)),
      cart: nextCart,
    });

    void syncUpsertParts([updated]);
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
    void syncDeletePart(partId);
  },
  addStockEntry(partId: string, qty: number, newPrice?: number) {
    const part = state.parts.find((p) => p.id === partId);
    if (!part) throw new Error("Peça não encontrada");
    if (!Number.isInteger(qty) || qty <= 0) throw new Error("Quantidade de entrada deve ser maior que zero");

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
      void syncMovementAndPart(updatedTarget, mov);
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
    if (supabaseEnabled && supabase) {
      void Promise.all([
        next.parts.length > 0 ? supabase.from("parts").upsert(next.parts.map(toPartRow), { onConflict: "id" }) : Promise.resolve(),
        next.sales.length > 0 ? supabase.from("sales").upsert(next.sales.map(toSaleRow), { onConflict: "id" }) : Promise.resolve(),
        next.movements.length > 0
          ? supabase.from("movements").upsert(next.movements.map(toMovementRow), { onConflict: "id" })
          : Promise.resolve(),
      ]);
    }
  },
  clearCatalog() {
    commit({ parts: [], cart: {}, sales: [], movements: [] });
    void syncClearAll();
  },
  resetDemo() {
    commit({ parts: seedParts, cart: {}, sales: [], movements: [] });
    void syncClearAll().then(() => syncUpsertParts(seedParts));
  },
};
