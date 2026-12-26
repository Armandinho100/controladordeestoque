// Apaga do Storage as fotos trocadas ou removidas, só depois que a mudança chegou à nuvem.
import { supabase } from "../supabase";

const CHAVE = "autopecas:fotos-apagar";
const BUCKET = "product-images";

const ler = (): string[] => {
  try { return JSON.parse(localStorage.getItem(CHAVE) ?? "[]") as string[]; }
  catch { return []; }
};
const gravar = (lista: string[]) => {
  try { localStorage.setItem(CHAVE, JSON.stringify(lista)); } catch { /* tenta em outra hora */ }
};
const caminho = (url: string) => decodeURIComponent(url.split(`/${BUCKET}/`)[1] ?? "");

export function marcarFoto(url?: string | null) {
  if (url && caminho(url)) gravar([...new Set([...ler(), url])]);
}

/** emUso: endereços de foto que as peças da nuvem usam agora. */
export async function limparFotos(emUso: (string | null)[]) {
  const usadas = new Set(emUso);
  const alvo = ler().filter((url) => !usadas.has(url));
  if (!supabase || alvo.length === 0) return;
  const { data, error } = await supabase.storage.from(BUCKET).remove(alvo.map(caminho));
  if (error) return;
  // sem permissão de apagar, o Supabase não dá erro, só devolve a lista vazia: tenta de novo depois
  const apagadas = new Set((data ?? []).map((arquivo) => arquivo.name));
  gravar(ler().filter((url) => !apagadas.has(caminho(url))));
}
