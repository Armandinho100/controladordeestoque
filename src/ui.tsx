import type { ReactNode } from "react";
import type { Part } from "./domain/types";
import { stockLevel } from "./domain/stock";

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

export const Icon = {
  Search: ({ size = 22 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
  ),
  Cart: ({ size = 24 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke}><circle cx="9" cy="20" r="1.5" /><circle cx="18" cy="20" r="1.5" /><path d="M3 4h2.5l2.2 11h10.6l2-8H6.5" /></svg>
  ),
  Box: ({ size = 24 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke}><path d="M4 8l8-4 8 4v9l-8 4-8-4z" /><path d="M4 8l8 4 8-4M12 12v9" /></svg>
  ),
  Chart: ({ size = 24 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke}><path d="M4 20V4M4 20h16" /><path d="M8 16v-4M12 16V8M16 16v-6" /></svg>
  ),
  Receipt: ({ size = 24 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke}><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></svg>
  ),
  Scan: ({ size = 24 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke}><path d="M4 7V5a1 1 0 011-1h2M17 4h2a1 1 0 011 1v2M20 17v2a1 1 0 01-1 1h-2M7 20H5a1 1 0 01-1-1v-2M8 12h8" /></svg>
  ),
  Nut: ({ size = 24 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke} strokeWidth={2}><path d="M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z" /><circle cx="12" cy="12" r="3" /></svg>
  ),
  Plus: ({ size = 16 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke} strokeWidth={2.5}><path d="M12 5v14M5 12h14" /></svg>
  ),
  Check: ({ size = 16 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke} strokeWidth={2.2}><circle cx="12" cy="12" r="9" /><path d="M8 12.5l2.7 2.7L16 9.5" /></svg>
  ),
  Alert: ({ size = 16 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke} strokeWidth={2.2}><path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17.5v.01" /></svg>
  ),
  Cross: ({ size = 16 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke} strokeWidth={2.2}><circle cx="12" cy="12" r="9" /><path d="M9 9l6 6M15 9l-6 6" /></svg>
  ),
};

/** Estado do saldo: sempre ícone + texto, nunca só cor. */
export function StockBadge({ part }: { part: Pick<Part, "stock" | "minStock"> }): ReactNode {
  const level = stockLevel(part);
  if (level === "out") return <span className="badge out"><Icon.Cross />Em falta</span>;
  if (level === "low") return <span className="badge low"><Icon.Alert />Baixo · {part.stock} un.</span>;
  return <span className="badge ok"><Icon.Check />{part.stock} un.</span>;
}
