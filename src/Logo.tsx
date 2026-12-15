export function Logo({ height = 46 }: { height?: number }) {
  return <img src="/logo.png" alt="Adrian Motos" height={height} style={{ height, width: "auto", display: "block" }} />;
}
