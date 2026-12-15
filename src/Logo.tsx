import { loja } from "./loja";

export function Logo({ height = 46 }: { height?: number }) {
  return <img src="/logo.png" alt={loja.nome} height={height} style={{ height, width: "auto", display: "block" }} />;
}
