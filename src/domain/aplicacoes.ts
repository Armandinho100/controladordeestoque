import type { Vehicle } from "./types";

const SEM_ANO = { yearFrom: 1990, yearTo: 2030 };
const MARCAS = ["honda", "yamaha", "suzuki", "kawasaki", "shineray", "dafra", "haojue", "bmw"];

/** Uma moto por linha (ou separadas por vírgula): "Honda CG 160 2016-2024", "Biz 125 2019". */
export const lerAplicacoes = (texto: string): Vehicle[] =>
  texto.split(/[\n,;]+/).map((l) => l.trim()).filter(Boolean).map((linha) => {
    const anos = linha.match(/\s((?:19|20)\d{2})(?:\s*(?:-|\/|a|até)\s*((?:19|20)\d{2}))?$/i);
    const nome = anos ? linha.slice(0, anos.index).trim() : linha;
    const [primeira, ...resto] = nome.split(/\s+/);
    const temMarca = resto.length > 0 && MARCAS.includes(primeira.toLowerCase());
    const de = Number(anos?.[1]);
    const ate = Number(anos?.[2] ?? anos?.[1]);
    return {
      make: temMarca ? primeira : "",
      model: temMarca ? resto.join(" ") : nome,
      ...(anos ? { yearFrom: Math.min(de, ate), yearTo: Math.max(de, ate) } : SEM_ANO),
    };
  });

export const textoAplicacoes = (lista: Vehicle[]): string[] =>
  lista.map((v) => {
    const nome = [v.make, v.model, v.engine].filter(Boolean).join(" ");
    if (v.yearFrom === SEM_ANO.yearFrom && v.yearTo === SEM_ANO.yearTo) return nome;
    return `${nome} ${v.yearFrom === v.yearTo ? v.yearFrom : `${v.yearFrom}-${v.yearTo}`}`;
  });
