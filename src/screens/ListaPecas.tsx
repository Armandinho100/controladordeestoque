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
    <div className={`planilha ${renderAction ? "" : "com-menu"}`} role="table" aria-label="Lista de peças">
      <div className="pl-row pl-head" role="row">
        <span className="pl-n">#</span><span className="pl-foto-col">Foto</span><span>Peça</span><span className="pl-local">Local</span>
        <span className="pl-qtd">Qtd.</span><span className="pl-preco">Preço</span><span />
      </div>
      {rows.map((p, i) => {
        const level = stockLevel(p);
        const moto = p.applications.map((a) => `${a.make} ${a.model}`.trim()).filter(Boolean).join(", ");
        return (
          <div className="pl-row" role="row" key={p.id}>
            <span className="pl-n">{i + 1}</span>
            <span className="pl-foto-col">
              {p.imageUrl ? <img className="produto-thumb" src={p.imageUrl} alt={`Foto de ${p.name}`} loading="lazy" /> : <span className="produto-thumb produto-thumb-vazio" aria-label="Sem foto">—</span>}
            </span>
            <div className="pl-nome">
              <strong>{p.name}</strong>
              <small>{[p.brand, p.sku, moto].filter(Boolean).join(" · ")}</small>
            </div>
            <span className="pl-local">{p.shelf}</span>
            <span className={`pl-qtd ${level}`}>{p.stock}</span>
            <span className="pl-preco">{brl(p.price)}</span>
            <div className="pl-acao">
              {renderAction ? renderAction(p) : (
                <details
                  className="menu"
                  onBlur={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.removeAttribute("open");
                  }}
                >
                  <summary
                    aria-label={`Ações de ${p.name}`}
                    onClick={(e) => {
                      e.currentTarget.focus();
                      const menu = e.currentTarget.closest("details");
                      if (!menu) return;
                      const rect = menu.getBoundingClientRect();
                      const alturaMenu = 150;
                      const espacoAbaixo = window.innerHeight - rect.bottom;
                      menu.classList.toggle("menu-up", espacoAbaixo < alturaMenu && rect.top > alturaMenu);
                    }}
                  >⋮</summary>
                  <div>
                    <small>Custo {brl(p.cost)} · margem {marginPct(p.price, p.cost).toLocaleString("pt-BR")}%</small>
                    <button onClick={(e) => { close(e.currentTarget); onEdit?.(p); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Editar</button>
                    <button className="danger" onClick={(e) => { close(e.currentTarget); onDelete?.(p); }}>Excluir</button>
                  </div>
                </details>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
