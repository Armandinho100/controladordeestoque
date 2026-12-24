/**
 * Lê um número digitado no padrão brasileiro: "1.234,50", "1.500", "89,9" ou "6.5".
 * Devolve NaN quando o texto não é um número.
 */
export const lerNumero = (texto: string): number => {
  const t = texto.trim();
  const limpo = t.includes(",") || /^\d{1,3}(\.\d{3})+$/.test(t)
    ? t.replace(/\./g, "").replace(",", ".")
    : t;
  return Number(limpo);
};
