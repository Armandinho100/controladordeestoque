import { loja } from "../loja";
import { useAppState } from "../store";
import { brl, stockLevel } from "../domain/stock";
import type { Sale } from "../domain/types";

const day = (d: Date | string) => new Date(d).toLocaleDateString("pt-BR");
const activeSales = (sales: Sale[]) => sales.filter((s) => s.status !== "cancelada");
const profit = (sales: Sale[]) =>
  activeSales(sales).reduce((t, s) => t + s.lines.reduce((u, l) => u + (l.unitPrice - l.unitCost) * l.qty - (l.estimatedTax ?? 0), 0), 0);
const sum = (sales: Sale[]) => activeSales(sales).reduce((t, s) => t + s.total, 0);

export function Painel() {
  const { parts, sales } = useAppState();
  const validas = activeSales(sales);
  const today = validas.filter((s) => day(s.at) === day(new Date()));

  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return {
      label: d.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", ""),
      total: sum(sales.filter((s) => day(s.at) === day(d))),
    };
  });
  const max = Math.max(1, ...week.map((w) => w.total));

  // Sugestão de compra: repor até o dobro do mínimo
  const buy = parts
    .filter((p) => stockLevel(p) !== "ok")
    .map((p) => ({ ...p, qty: Math.max(1, p.minStock * 2 - p.stock) }))
    .sort((a, b) => a.stock - b.stock);
  const buyCost = buy.reduce((t, p) => t + p.qty * p.cost, 0);

  const since = Date.now() - 30 * 86400000;
  const sold = new Map<string, number>();
  validas
    .filter((s) => new Date(s.at).getTime() >= since)
    .forEach((s) => s.lines.forEach((l) => sold.set(l.partId, (sold.get(l.partId) ?? 0) + l.qty)));
  const top = [...sold].sort((a, b) => b[1] - a[1]).slice(0, 5);

  const message = encodeURIComponent(
    `Pedido de compra - ${loja.nome}\n\n` + buy.map((p) => `${p.qty}x ${p.name} (${p.brand}, ${p.sku})`).join("\n"),
  );

  const kpis = [
    { label: "Vendido hoje", value: brl(sum(today)), hint: `${today.length} venda(s)` },
    { label: "Lucro bruto hoje", value: brl(profit(today)), hint: "preço menos custo" },
    { label: "Para repor", value: String(buy.length), hint: `${parts.filter((p) => p.stock <= 0).length} em falta` },
    {
      label: "Valor em estoque (custo)",
      value: brl(parts.reduce((t, p) => t + p.cost * Math.max(0, p.stock), 0)),
      hint: `${parts.length} peça(s) cadastradas`,
    },
  ];

  return (
    <>
      <h1 className="title">Painel</h1>
      <div className="cards">
        {kpis.map((k) => (
          <div className="card" key={k.label}>
            <span className="label">{k.label}</span>
            <span className="value">{k.value}</span>
            <span className="muted">{k.hint}</span>
          </div>
        ))}
      </div>

      <section className="panel">
        <header>
          <h2>Comprar agora</h2>
          {buy.length > 0 && (
            <a className="pill" href={`https://wa.me/?text=${message}`} target="_blank" rel="noreferrer">
              Enviar lista no WhatsApp
            </a>
          )}
        </header>
        {buy.length === 0 && <p className="muted">Nada para repor.</p>}
        {buy.map((p) => (
          <div className="item-linha" key={p.id}>
            <div>
              <strong>{p.name}</strong>
              <div className="muted">{p.brand} · restam {p.stock} (mín. {p.minStock})</div>
            </div>
            <strong>comprar {p.qty}</strong>
          </div>
        ))}
        {buy.length > 0 && <p className="muted">Investimento estimado: {brl(buyCost)}</p>}
      </section>

      <div className="split">
        <section className="panel">
          <header><h2>Últimos 7 dias</h2><span className="muted">{brl(week.reduce((t, w) => t + w.total, 0))}</span></header>
          <div className="bars">
            {week.map((w, i) => (
              <div key={i} title={brl(w.total)}>
                <span style={{ height: `${(w.total / max) * 100}%` }} />
                <small>{w.label}</small>
              </div>
            ))}
          </div>
        </section>
        <section className="panel">
          <header><h2>Mais vendidas (30 dias)</h2></header>
          {top.length === 0 && <p className="muted">Ainda sem vendas.</p>}
          {top.map(([id, qty]) => (
            <div className="item-linha" key={id}>
              <span>{parts.find((p) => p.id === id)?.name ?? "Peça excluída"}</span>
              <strong>{qty} un.</strong>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
