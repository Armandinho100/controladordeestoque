import { useMemo, useState } from "react";
import { searchParts } from "../domain/search";
import { brl, marginPct, stockLevel } from "../domain/stock";
import { actions, useAppState } from "../store";
import { StockBadge } from "../ui";

type Filter = "todos" | "out" | "low";
const order = { out: 0, low: 1, ok: 2 } as const;

export function Estoque() {
  const { parts, sales, movements } = useAppState();
  const [filter, setFilter] = useState<Filter>("todos");
  const [query, setQuery] = useState("");

  const counts = useMemo(() => {
    let out = 0;
    let low = 0;
    let value = 0;
    for (const p of parts) {
      const l = stockLevel(p);
      if (l === "out") out++;
      else if (l === "low") low++;
      value += p.cost * p.stock;
    }
    return { out, low, value };
  }, [parts]);

  const rows = useMemo(() => {
    const base = searchParts(parts, query, { limit: 500 }).map((h) => h.part);
    return base
      .filter((p) => filter === "todos" || stockLevel(p) === filter)
      .sort((a, b) => order[stockLevel(a)] - order[stockLevel(b)] || a.name.localeCompare(b.name, "pt-BR"));
  }, [parts, query, filter]);

  return (
    <>
      <div className="cards">
        <div className="card"><span className="label">Peças cadastradas</span><span className="value">{parts.length}</span></div>
        <div className="card"><span className="label">Em falta</span><span className="value" style={{ color: "var(--out-fg)" }}>{counts.out}</span></div>
        <div className="card"><span className="label">Abaixo do mínimo</span><span className="value" style={{ color: "var(--low-fg)" }}>{counts.low}</span></div>
        <div className="card"><span className="label">Valor em estoque (custo)</span><span className="value">{brl(counts.value)}</span></div>
      </div>

      <div className="chips">
        <label className="sr-only" htmlFor="eq">Filtrar estoque</label>
        <input
          id="eq"
          type="search"
          placeholder="Filtrar por nome, código ou veículo"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ height: 44, minWidth: 260, padding: "0 14px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--surface)" }}
        />
        {(["todos", "out", "low"] as const).map((f) => (
          <button key={f} className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f === "todos" ? "Todas" : f === "out" ? "Em falta" : "Baixo"}
          </button>
        ))}
      </div>

      <div className="table-wrap">
        <table className="t">
          <thead>
            <tr>
              <th scope="col" style={{ width: "34%" }}>Peça</th>
              <th scope="col" style={{ width: "10%" }}>Local</th>
              <th scope="col" style={{ width: "18%" }}>Saldo</th>
              <th scope="col" className="num" style={{ width: "10%" }}>Mínimo</th>
              <th scope="col" className="num" style={{ width: "14%" }}>Preço</th>
              <th scope="col" className="num" style={{ width: "14%" }}>Margem</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <th scope="row">
                  <div className="part-name">{p.name}</div>
                  <div className="part-meta"><span className="mono">{p.sku}</span> · {p.brand}</div>
                </th>
                <td className="mono">{p.shelf}</td>
                <td><StockBadge part={p} /></td>
                <td className="num">{p.minStock}</td>
                <td className="num price">{brl(p.price)}</td>
                <td className="num">{marginPct(p.price, p.cost).toLocaleString("pt-BR")}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="muted" style={{ fontSize: 13 }}>
        {sales.length} vendas e {movements.length} movimentações registradas neste aparelho.{" "}
        <button className="btn" style={{ height: 36, marginLeft: 8 }} onClick={() => confirm("Voltar aos dados de exemplo? As vendas feitas aqui serão apagadas.") && actions.resetDemo()}>
          Restaurar dados de exemplo
        </button>
      </p>
    </>
  );
}
