import { useMemo, useRef, useState } from "react";
import { searchParts } from "../domain/search";
import type { Part } from "../domain/types";
import { actions, useAppState } from "../store";
import { Icon } from "../ui";

export function Contar() {
  const { parts } = useAppState();
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [counted, setCounted] = useState(0);
  const [done, setDone] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = parts.find((p) => p.id === selectedId) ?? null;
  const hits = useMemo(() => (query.trim() ? searchParts(parts, query, { limit: 5 }) : []), [parts, query]);

  const pick = (p: Part) => {
    setSelectedId(p.id);
    setCounted(p.stock);
    setQuery("");
    setDone(null);
  };
  const diff = selected ? counted - selected.stock : 0;

  const confirm = () => {
    if (!selected) return;
    actions.recordCount(selected.id, counted);
    setDone(
      diff === 0
        ? `${selected.sku}: confere com o sistema.`
        : `${selected.sku}: saldo ajustado de ${selected.stock} para ${counted} un.`,
    );
    setSelectedId(null);
    inputRef.current?.focus();
  };

  return (
    <div className="stack" style={{ maxWidth: 460 }}>
      <div className="stack" style={{ gap: 4 }}>
        <h1 className="title">Conferir estoque</h1>
        <p className="muted" style={{ margin: 0 }}>
          Confira a prateleira: encontre a peça, informe quantas unidades existem de verdade e o app corrige o saldo.
        </p>
      </div>
      <div className="stack" style={{ gap: 8 }}>
        <label htmlFor="c" className="muted" style={{ fontSize: 13, fontWeight: 600 }}>
          Código de barras, código da peça ou nome
        </label>
        <div className="search">
          <Icon.Scan />
          <input
            id="c"
            ref={inputRef}
            type="search"
            autoComplete="off"
            autoFocus
            placeholder="Passe o leitor ou digite"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && hits[0]) pick(hits[0].part);
            }}
          />
        </div>
        {hits.length > 0 && (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
            {hits.map(({ part }) => (
              <li key={part.id}>
                <button className="btn" style={{ width: "100%", height: "auto", minHeight: 56, justifyContent: "space-between", textAlign: "left", padding: "8px 16px" }} onClick={() => pick(part)}>
                  <span>
                    <span className="part-name">{part.name}</span>
                    <span className="part-meta" style={{ display: "block" }}>
                      <span className="mono">{part.sku}</span> · {part.brand} · {part.shelf}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {done && (
        <div className="notice" style={{ background: "var(--ok-bg)", color: "var(--ok-fg)" }} role="status">
          <Icon.Check size={18} /> {done}
        </div>
      )}

      {selected && (
        <div className="count-box">
          <div>
            <div className="part-name" style={{ fontSize: 17 }}>{selected.name}</div>
            <div className="part-meta">
              <span className="mono">{selected.sku}</span> · {selected.brand} · Prateleira <strong className="mono">{selected.shelf}</strong>
            </div>
          </div>
          <div className="total" style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
            <span className="muted">Saldo no sistema</span>
            <strong style={{ fontSize: 18 }}>{selected.stock} un.</strong>
          </div>
          <div className="stack" style={{ gap: 8 }}>
            <span style={{ fontWeight: 600, fontSize: 14 }}>Quantidade contada</span>
            <div className="stepper">
              <button aria-label="Diminuir contagem" onClick={() => setCounted((c) => Math.max(0, c - 1))}>−</button>
              <output aria-live="polite">{counted}</output>
              <button className="plus" aria-label="Aumentar contagem" onClick={() => setCounted((c) => c + 1)}>+</button>
            </div>
          </div>
          {diff === 0 ? (
            <div className="notice" style={{ background: "var(--ok-bg)", color: "var(--ok-fg)" }}>
              <Icon.Check size={18} /> Confere com o sistema
            </div>
          ) : (
            <div className="notice" style={{ background: "var(--low-bg)", color: "var(--low-fg)" }}>
              <Icon.Alert size={18} /> Diferença de {diff > 0 ? "+" : "−"}{Math.abs(diff)} un. · será registrada no inventário
            </div>
          )}
          <button className="btn btn-primary" onClick={confirm}>Confirmar contagem</button>
        </div>
      )}
    </div>
  );
}
