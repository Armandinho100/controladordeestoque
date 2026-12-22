// Sincronização com o Supabase: fila offline e leitura da nuvem.
// Regra principal: o saldo (stock) é calculado pelo banco a partir das movimentações.
import { supabase } from "../supabase";
import type { Movement, Part, Sale } from "../domain/types";

export interface Data { parts: Part[]; sales: Sale[]; movements: Movement[] }
type Table = "parts" | "sales" | "movements";
type Op =
  | { kind: "upsert"; table: Table; rows: object[] }
  | { kind: "delete"; table: Table; id?: string };

const QUEUE = "autopecas:fila";
const SYNCED = "autopecas:sincronizado";
const BACKUP = "autopecas:backup-antes-sync";

const read = (): Op[] => {
  try { return JSON.parse(localStorage.getItem(QUEUE) ?? "[]") as Op[]; } catch { return []; }
};
let queue = read();
let version = 0;
let error: string | null = null;
let status: { pending: number; error: string | null } = { pending: queue.length, error };
const listeners = new Set<() => void>();

function save() {
  try { localStorage.setItem(QUEUE, JSON.stringify(queue)); } catch { /* segue em memória */ }
  status = { pending: queue.length, error };
  listeners.forEach((l) => l());
}
export const getStatus = () => status;
export const onStatus = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export const partRow = (p: Part, withStock = false) => ({
  id: p.id, sku: p.sku, name: p.name, brand: p.brand, oem: p.oem ?? [], barcode: p.barcode ?? null, image_url: p.imageUrl ?? null,
  shelf: p.shelf, cost: p.cost, price: p.price, tax_rate: p.taxRate ?? null, min_stock: p.minStock,
  applications: p.applications ?? [], equivalent_ids: p.equivalentIds ?? [],
  updated_at: new Date().toISOString(),
  ...(withStock ? { stock: p.stock } : {}),
});
export const saleRow = (s: Sale) => ({ id: s.id, at: s.at, payment: s.payment, lines: s.lines, total: s.total, status: s.status ?? "concluida" });
export const movementRow = (m: Movement) => ({
  id: m.id, at: m.at, part_id: m.partId, delta: m.delta, reason: m.reason, ref: m.ref ?? null,
});

export const upsert = (table: Table, rows: object[]): Op => ({ kind: "upsert", table, rows });
export const remove = (table: Table, id?: string): Op => ({ kind: "delete", table, id });

export function enqueue(...ops: Op[]) {
  if (!supabase) return;
  queue.push(...ops.filter((o) => o.kind === "delete" || o.rows.length > 0));
  version++;
  save();
  void flush();
}

/** Envio completo (backup ou primeira carga): movimentos antes, para o saldo não somar duas vezes. */
export const fullUpload = (d: Data) =>
  enqueue(
    upsert("movements", d.movements.map(movementRow)),
    upsert("sales", d.sales.map(saleRow)),
    upsert("parts", d.parts.map((p) => partRow(p, true))),
  );

let flushing: Promise<void> | null = null;
export function flush(): Promise<void> {
  flushing ??= (async () => {
    const db = supabase;
    if (!db || !navigator.onLine) return;
    const { data } = await db.auth.getSession();
    if (!data.session) return;
    while (queue.length > 0) {
      const op = queue[0];
      const res = op.kind === "upsert"
        // movimentações repetidas são ignoradas: reenviar nunca baixa o estoque duas vezes
        ? await db.from(op.table).upsert(op.rows, { onConflict: "id", ignoreDuplicates: op.table === "movements" })
        : op.id
          ? await db.from(op.table).delete().eq("id", op.id)
          : await db.from(op.table).delete().neq("id", "");
      if (res.error) { error = res.error.message; break; }
      error = null;
      queue.shift();
      save();
    }
    save();
  })().finally(() => { flushing = null; });
  return flushing;
}

async function fetchAll(table: Table, order: string, asc: boolean, max: number) {
  const rows: any[] = [];
  for (let from = 0; from < max; from += 1000) {
    const { data, error: e } = await supabase!.from(table).select("*")
      .order(order, { ascending: asc }).order("id").range(from, from + 999);
    if (e) throw e;
    rows.push(...data);
    if (data.length < 1000) break;
  }
  return rows;
}

let local: () => Data;
let replace: (d: Data) => void;
export function configureSync(get: () => Data, set: (d: Data) => void) { local = get; replace = set; }

export async function syncNow() {
  if (!supabase || !navigator.onLine) return;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return;
  await flush();
  if (queue.length > 0) return; // nunca sobrescreve o que ainda não foi enviado
  const seen = version;
  try {
    const [p, s, m] = await Promise.all([
      fetchAll("parts", "name", true, 20000),
      fetchAll("sales", "at", false, 5000),
      fetchAll("movements", "at", false, 5000),
    ]);
    if (seen !== version) return;
    const first = !localStorage.getItem(SYNCED);
    if (first) localStorage.setItem(BACKUP, JSON.stringify(local()));
    localStorage.setItem(SYNCED, "1");
    if (first && p.length === 0 && local().parts.length > 0) return fullUpload(local());
    replace({
      parts: p.map((r) => ({
        id: r.id, sku: r.sku, name: r.name, brand: r.brand, oem: r.oem ?? [], barcode: r.barcode ?? undefined,
        shelf: r.shelf, cost: Number(r.cost), price: Number(r.price), taxRate: r.tax_rate == null ? null : Number(r.tax_rate), stock: r.stock, minStock: r.min_stock,
        applications: r.applications ?? [], equivalentIds: r.equivalent_ids ?? [], imageUrl: r.image_url ?? undefined,
      })),
      sales: s.map((r) => ({ id: r.id, at: r.at, payment: r.payment, lines: r.lines ?? [], total: Number(r.total), status: r.status === "cancelada" ? "cancelada" : "concluida" })),
      movements: m.map((r) => ({
        id: r.id, at: r.at, partId: r.part_id, delta: r.delta, reason: r.reason, ref: r.ref ?? undefined,
      })),
    });
    error = null;
    save();
  } catch (e) {
    error = (e as { message?: string }).message ?? "Falha ao ler a nuvem";
    save();
  }
}