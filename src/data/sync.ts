// Sincronização com o Supabase: fila offline, leitura da nuvem e eventos em tempo real.
import { supabase } from "../supabase";
import { limparFotos } from "./fotos";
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
  try { return JSON.parse(localStorage.getItem(QUEUE) ?? "[]") as Op[]; }
  catch { return []; }
};

// os erros do Supabase não são "instanceof Error", mas trazem a mensagem
const motivo = (cause: unknown, padrao: string) => (cause as { message?: string } | null)?.message || padrao;

let queue = read();
let version = 0;
let error: string | null = null;
let status: { pending: number; error: string | null } = { pending: queue.length, error };
const listeners = new Set<() => void>();

function save() {
  try { localStorage.setItem(QUEUE, JSON.stringify(queue)); } catch { /* segue em memória */ }
  status = { pending: queue.length, error };
  listeners.forEach((listener) => listener());
}

export const getStatus = () => status;
export const onStatus = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export const partRow = (p: Part, withStock = false) => ({
  id: p.id, sku: p.sku, name: p.name, brand: p.brand, oem: p.oem ?? [],
  barcode: p.barcode ?? null, image_url: p.imageUrl ?? null, shelf: p.shelf,
  cost: p.cost, price: p.price, min_stock: p.minStock,
  applications: p.applications ?? [], equivalent_ids: p.equivalentIds ?? [],
  updated_at: new Date().toISOString(),
  tax_rate: p.taxRate ?? null,
  ...(withStock ? { stock: p.stock } : {}),
});

export const saleRow = (s: Sale) => ({
  id: s.id, at: s.at, payment: s.payment, lines: s.lines, total: s.total,
  status: s.status ?? "concluida",
});
export const movementRow = (m: Movement) => ({
  id: m.id, at: m.at, part_id: m.partId, delta: m.delta, reason: m.reason, ref: m.ref ?? null,
});
export const upsert = (table: Table, rows: object[]): Op => ({ kind: "upsert", table, rows });
export const remove = (table: Table, id?: string): Op => ({ kind: "delete", table, id });

export function enqueue(...ops: Op[]) {
  if (!supabase) return;
  queue.push(...ops.filter((op) => op.kind === "delete" || op.rows.length > 0));
  version++;
  save();
  void flush();
}

/** Envio completo (backup ou primeira carga): movimentos antes, para o saldo não somar duas vezes. */
export const fullUpload = (d: Data) => enqueue(
  upsert("movements", d.movements.map(movementRow)),
  upsert("sales", d.sales.map(saleRow)),
  upsert("parts", d.parts.map((p) => partRow(p, true))),
);

// linhas que uma operação grava, para não passar na frente de algo que ainda não subiu
const chaves = (op: Op): string[] =>
  op.kind === "delete"
    ? [`${op.table}:${op.id}`]
    : op.rows.map((row) => `${op.table}:${(row as { id: string }).id}`);

const dependeDe = (op: Op, presas: Set<string>) =>
  chaves(op).some((chave) => presas.has(chave)) ||
  (op.kind === "upsert" && op.table === "movements" &&
    op.rows.some((row) => presas.has(`parts:${(row as { part_id: string }).part_id}`)));

// true quando a fila não pôde ser processada (sem rede, servidor fora, sessão vencida)
let interrompido = false;

let flushing: Promise<void> | null = null;
export function flush(): Promise<void> {
  if (flushing) return flushing;
  flushing = (async () => {
    const db = supabase;
    if (!db || !navigator.onLine) return;
    const { data, error: sessionError } = await db.auth.getSession();
    if (sessionError) throw sessionError;
    if (!data.session) return;
    interrompido = false;
    const presas = new Set<string>();
    let recusa: string | null = null;
    let i = 0;
    while (i < queue.length) {
      const op = queue[i];
      if (dependeDe(op, presas)) {
        chaves(op).forEach((chave) => presas.add(chave));
        i++;
        continue;
      }
      const result = op.kind === "upsert"
        ? await db.from(op.table).upsert(op.rows, {
            onConflict: "id", ignoreDuplicates: op.table === "movements",
          })
        : op.id
          ? await db.from(op.table).delete().eq("id", op.id)
          : await db.from(op.table).delete().neq("id", "");
      if (result.error) {
        // diz em qual tabela o banco recusou
        const mensagem = `${op.table}: ${result.error.message}`;
        const recusado = result.status >= 400 && result.status < 500 && ![401, 408, 429].includes(result.status);
        // falha de rede, ou limpeza geral recusada: para tudo e tenta de novo depois
        if (!recusado || (op.kind === "delete" && !op.id)) throw new Error(mensagem);
        // o item recusado continua na fila; os que não dependem dele seguem
        recusa ??= mensagem;
        chaves(op).forEach((chave) => presas.add(chave));
        i++;
        continue;
      }
      queue.splice(i, 1);
      save();
    }
    error = recusa;
    save();
  })().catch((cause: unknown) => {
    interrompido = true;
    error = motivo(cause, "Falha ao enviar dados para o Supabase");
    save();
  }).finally(() => { flushing = null; });
  return flushing;
}

/** Junta a nuvem com o que ainda não subiu, para nada sumir da tela do aparelho. */
function comPendentes(nuvem: Data, aparelho: Data): Data {
  const ids: Record<Table, Set<string>> = { parts: new Set(), sales: new Set(), movements: new Set() };
  const apagadas = new Set<string>();
  for (const op of queue) {
    if (op.kind === "upsert") op.rows.forEach((row) => ids[op.table].add((row as { id: string }).id));
    else if (op.table === "parts" && op.id) apagadas.add(op.id);
  }
  const juntar = <T extends { id: string }>(remoto: T[], meu: T[], pendentes: Set<string>) =>
    [...meu.filter((x) => pendentes.has(x.id)), ...remoto.filter((x) => !pendentes.has(x.id))];

  const saldo = new Map<string, number>();
  aparelho.movements
    .filter((m) => ids.movements.has(m.id) && !nuvem.movements.some((n) => n.id === m.id))
    .forEach((m) => saldo.set(m.partId, (saldo.get(m.partId) ?? 0) + m.delta));

  const porData = (a: { at: string }, b: { at: string }) => Date.parse(b.at) - Date.parse(a.at);
  return {
    parts: juntar(
      nuvem.parts.map((p) => ({ ...p, stock: p.stock + (saldo.get(p.id) ?? 0) })),
      aparelho.parts, ids.parts,
    ).filter((p) => !apagadas.has(p.id)),
    sales: juntar(nuvem.sales, aparelho.sales, ids.sales).sort(porData),
    movements: juntar(nuvem.movements, aparelho.movements, ids.movements).sort(porData),
  };
}

async function fetchAll(table: Table, order: string, asc: boolean, max: number) {
  const rows: any[] = [];
  for (let from = 0; from < max; from += 1000) {
    const { data, error: fetchError } = await supabase!.from(table).select("*")
      .order(order, { ascending: asc }).order("id").range(from, from + 999);
    if (fetchError) throw fetchError;
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

let local: () => Data;
let replace: (data: Data) => void;
export function configureSync(get: () => Data, set: (data: Data) => void) {
  local = get;
  replace = set;
}

let syncing: Promise<void> | null = null;
/** Impede leituras simultâneas de nuvem de sobrescreverem o estado umas das outras. */
export function syncNow(): Promise<void> {
  if (syncing) return syncing;
  syncing = (async () => {
    const db = supabase;
    if (!db || !navigator.onLine) return;
    try {
      const { data, error: sessionError } = await db.auth.getSession();
      if (sessionError) throw sessionError;
      if (!data.session) return;
      await flush();
      // limpeza geral pendente: não mistura com a nuvem
      if (interrompido || queue.some((op) => op.kind === "delete" && !op.id)) return;

      const seen = version;
      const [parts, sales, movements] = await Promise.all([
        fetchAll("parts", "name", true, 20000),
        fetchAll("sales", "at", false, 5000),
        fetchAll("movements", "at", false, 5000),
      ]);
      if (seen !== version) return;

      const first = !localStorage.getItem(SYNCED);
      if (first) localStorage.setItem(BACKUP, JSON.stringify(local()));
      if (first && parts.length === 0 && local().parts.length > 0) {
        localStorage.setItem(SYNCED, "1");
        fullUpload(local());
        return;
      }

      replace(comPendentes({
        parts: parts.map((row) => ({
          id: row.id, sku: row.sku, name: row.name, brand: row.brand, oem: row.oem ?? [],
          barcode: row.barcode ?? undefined, shelf: row.shelf, cost: Number(row.cost),
          price: Number(row.price), stock: Number(row.stock), minStock: row.min_stock,
          applications: row.applications ?? [], equivalentIds: row.equivalent_ids ?? [],
          imageUrl: row.image_url ?? undefined,
          taxRate: row.tax_rate == null ? null : Number(row.tax_rate),
        })),
        sales: sales.map((row) => ({
          id: row.id, at: row.at, payment: row.payment, lines: row.lines ?? [], total: Number(row.total),
          status: row.status ?? "concluida",
        })),
        movements: movements.map((row) => ({
          id: row.id, at: row.at, partId: row.part_id, delta: row.delta,
          reason: row.reason, ref: row.ref ?? undefined,
        })),
      }, local()));
      localStorage.setItem(SYNCED, "1");
      if (queue.length === 0) {
        error = null;
        void limparFotos(parts.map((row) => row.image_url)).catch(() => undefined);
      }
      save();
    } catch (cause) {
      error = motivo(cause, "Falha ao ler a nuvem");
      save();
    }
  })().finally(() => { syncing = null; });
  return syncing;
}

/** Assina alterações remotas; syncNow faz a leitura autenticada dos dados completos. */
export function subscribeToChanges(onChange: () => void): () => void {
  const db = supabase;
  if (!db) return () => undefined;
  const channel = db.channel("adrian-motos-dados-compartilhados")
    .on("postgres_changes", { event: "*", schema: "public", table: "parts" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "sales" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "movements" }, onChange)
    .subscribe((state) => {
      if (state === "SUBSCRIBED") onChange();
    });
  return () => { void db.removeChannel(channel); };
}
