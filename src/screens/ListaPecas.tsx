import type { ReactNode } from "react";
import { brl, marginPct, stockLevel } from "../domain/stock";
import type { Part } from "../domain/types";

export function ListaPecas({ rows, onEdit, onDelete, renderAction }: {
  rows: Part[];
  onEdit?: (p: Part) => void;
  onDelete?: (p: Part) => void;
  /** Se informado, mostra este botão no lugar do menu ⋮ (usado no Balcão). */
  renderAction?: (p: Part) => ReactNode;
}) {
  const close = (el: HTMLElement) => el.closest("details")?.removeAttribute("open");

  return (
    <div className={`pecas ${renderAction ? "modo-venda" : ""}`} role="table" aria-label="Lista de peças">
      <div className="peca head" role="row">
        <span>Peça</span><span>Local</span><span>Quantidade</span><span>Preço</span><span />
      </div>
      {rows.map((p) => {
        const moto = p.applications.map((a) => `${a.make} ${a.model}`.trim()).filter(Boolean).join(", ");
        return (
          <div className={`peca ${stockLevel(p)}`} role="row" key={p.id}>
            <div className="c-nome">
              <strong>{p.name}</strong>
              <small>{[p.brand, p.sku, moto].filter(Boolean).join(" · ")}</small>
            </div>
            <div className="c-local"><span className="tag">{p.shelf}</span></div>
            <div className="c-qtd"><b>{p.stock}</b></div>
            <div className="c-preco">{brl(p.price)}</div>
            {renderAction ? (
              <div className="c-acao">{renderAction(p)}</div>
            ) : (
              <details
                className="menu c-acao"
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.removeAttribute("open");
                }}
              >
                <summary aria-label={`Ações de ${p.name}`} onClick={(e) => e.currentTarget.focus()}>⋮</summary>
                <div>
                  <small>Custo {brl(p.cost)} · margem {marginPct(p.price, p.cost).toLocaleString("pt-BR")}%</small>
                  <button onClick={(e) => { close(e.currentTarget); onEdit?.(p); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Editar</button>
                  <button className="danger" onClick={(e) => { close(e.currentTarget); onDelete?.(p); }}>Excluir</button>
                </div>
              </details>
            )}
          </div>
        );
      })}
    </div>
  );
}
