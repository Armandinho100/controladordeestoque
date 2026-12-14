import { normalize } from "./search";
import type { Part } from "./types";

/**
 * Venda casada: peça que costuma ir junto. Chave = primeira palavra do nome da
 * peça no carrinho; valor = palavras que identificam as sugestões.
 * Regras fixas por enquanto; no futuro vêm do histórico de vendas da loja.
 */
const COMPANIONS: Record<string, string[]> = {
  pastilha: ["disco", "fluido"],
  disco: ["pastilha", "fluido"],
  filtro: ["oleo"],
  vela: ["cabo"],
};

const firstWord = (p: Part) => normalize(p.name).split(" ")[0] ?? "";

/** Sugere peças com saldo que ainda não estão no carrinho. */
export function suggestCompanions(cart: Record<string, number>, parts: Part[], limit = 2): Part[] {
  const inCart = parts.filter((p) => (cart[p.id] ?? 0) > 0);
  // Palavras que o carrinho já cobre: não sugerir "pastilha" se já há uma, de qualquer marca.
  const covered = new Set(inCart.flatMap((p) => normalize(p.name).split(" ")));
  const wanted = new Set(inCart.flatMap((p) => COMPANIONS[firstWord(p)] ?? []).filter((w) => !covered.has(w)));
  const seen = new Set<string>();
  const out: Part[] = [];
  for (const word of wanted) {
    const match = parts.find(
      (p) => p.stock > 0 && !(cart[p.id] > 0) && !seen.has(p.id) && normalize(p.name).split(" ").includes(word),
    );
    if (match) {
      seen.add(match.id);
      out.push(match);
    }
    if (out.length >= limit) break;
  }
  return out;
}
