import type { Part } from "./types";

/** Minúsculas, sem acento, só letras/números/espaço. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Distância de edição limitada: devolve `max + 1` se passar do limite. */
export function editDistance(a: string, b: string, max = 2): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** Apelidos comuns de balcão e oficina. Chave e valor já normalizados. */
const SYNONYMS: Record<string, string> = {
  patilha: "pastilha",
  pastilhas: "pastilha",
  lona: "pastilha",
  lonas: "pastilha",
  discos: "disco",
  filtros: "filtro",
  velas: "vela",
  amortecedores: "amortecedor",
  correias: "correia",
  oleo: "oleo",
  relacao: "corrente",
  transmissao: "corrente",
  kit: "corrente",
  camara: "camara",
  pneus: "pneu",
  cabos: "cabo",
  manete: "manete",
  manetes: "manete",
  retrovisor: "espelho",
  retrovisores: "espelho",
};

const isYear = (t: string) => /^(19|20)\d{2}$/.test(t);

interface Indexed {
  part: Part;
  words: string[];
  codes: string[];
  vehicleText: string[];
}

function indexPart(part: Part): Indexed {
  const words = normalize(`${part.name} ${part.brand}`).split(" ").filter(Boolean);
  const codes = [part.sku, part.barcode ?? "", ...part.oem].map((c) => normalize(c).replace(/ /g, ""));
  const vehicleText = part.applications.flatMap((v) =>
    normalize(`${v.make} ${v.model} ${v.engine ?? ""}`).split(" ").filter(Boolean),
  );
  return { part, words, codes, vehicleText };
}

function scoreToken(token: string, ix: Indexed): number {
  if (isYear(token)) {
    const y = Number(token);
    const fits = ix.part.applications.some((v) => y >= v.yearFrom && y <= v.yearTo);
    return fits ? 5 : ix.part.applications.length === 0 ? 1 : 0;
  }
  const compact = token.replace(/ /g, "");
  let best = 0;

  for (const code of ix.codes) {
    if (!code) continue;
    if (code === compact) best = Math.max(best, 100);
    else if (compact.length >= 3 && code.startsWith(compact)) best = Math.max(best, 60);
    else if (compact.length >= 4 && code.includes(compact)) best = Math.max(best, 35);
  }
  for (const w of ix.words) {
    if (w === token) best = Math.max(best, 30);
    else if (token.length >= 2 && w.startsWith(token)) best = Math.max(best, 22);
    else if (token.length >= 4 && editDistance(w, token, token.length >= 7 ? 2 : 1) <= (token.length >= 7 ? 2 : 1)) {
      best = Math.max(best, 15);
    }
  }
  for (const w of ix.vehicleText) {
    if (w === token) best = Math.max(best, 20);
    else if (token.length >= 2 && w.startsWith(token)) best = Math.max(best, 12);
    else if (token.length >= 4 && editDistance(w, token, 1) <= 1) best = Math.max(best, 8);
  }
  return best;
}

export interface SearchOptions {
  onlyInStock?: boolean;
  limit?: number;
}

export interface SearchHit {
  part: Part;
  score: number;
}

/**
 * Busca universal: todas as palavras da consulta precisam bater em algum campo
 * (nome, marca, códigos, veículo). Tolera erro de digitação e acento.
 * Empate: quem tem saldo vem primeiro.
 */
export function searchParts(parts: Part[], query: string, opts: SearchOptions = {}): SearchHit[] {
  const q = normalize(query);
  const tokens = q
    .split(" ")
    .filter(Boolean)
    .map((t) => SYNONYMS[t] ?? t);
  const pool = opts.onlyInStock ? parts.filter((p) => p.stock > 0) : parts;
  if (tokens.length === 0) {
    return pool.slice(0, opts.limit ?? 50).map((part) => ({ part, score: 0 }));
  }
  const hits: SearchHit[] = [];
  for (const part of pool) {
    const ix = indexPart(part);
    let total = 0;
    let ok = true;
    for (const t of tokens) {
      const s = scoreToken(t, ix);
      if (s <= 0) {
        ok = false;
        break;
      }
      total += s;
    }
    if (ok) hits.push({ part, score: total });
  }
  hits.sort((a, b) => b.score - a.score || Number(b.part.stock > 0) - Number(a.part.stock > 0) || a.part.price - b.part.price);
  return hits.slice(0, opts.limit ?? 50);
}

/**
 * Primeira peça equivalente que tem saldo:
 * 1) vinculada diretamente em `equivalentIds`;
 * 2) mesma moto/aplicação + mesmo tipo de peça (primeira palavra do nome).
 */
export function findInStockEquivalent(part: Part, all: Part[]): Part | undefined {
  const direct = part.equivalentIds
    .map((id) => all.find((p) => p.id === id))
    .find((p): p is Part => !!p && p.stock > 0);
  if (direct) return direct;

  const partTokens = normalize(part.name)
    .split(" ")
    .filter((w) => w.length >= 3)
    .map((w) => SYNONYMS[w] ?? w);
  const primaryType = partTokens[0];
  const appTokens = part.applications
    .flatMap((v) => normalize(`${v.make} ${v.model} ${v.engine ?? ""}`).split(" "))
    .filter((w) => w.length >= 2);

  if (!primaryType) return undefined;

  return all.find((candidate) => {
    if (candidate.id === part.id || candidate.stock <= 0) return false;
    const candNameTokens = normalize(candidate.name)
      .split(" ")
      .map((w) => SYNONYMS[w] ?? w);
    if (!candNameTokens.includes(primaryType)) return false;

    if (appTokens.length === 0) return true;
    const candAppText = normalize(
      candidate.applications.map((v) => `${v.make} ${v.model} ${v.engine ?? ""}`).join(" "),
    );
    return appTokens.some((appWord) => candAppText.includes(appWord));
  });
}