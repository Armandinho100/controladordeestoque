import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { brl, marginPct, stockLevel } from "../domain/stock";
import type { Part } from "../domain/types";

export function ListaPecas({ rows, onEdit, onDelete, renderAction }: {
  rows: Part[];
  onEdit?: (p: Part) => void;
  onDelete?: (p: Part) => void;
  /** Se informado, mostra este botão no lugar do menu ⋮ (usado no Balcão). */
  renderAction?: (p: Part) => ReactNode;
}) {
  const [imagemAberta, setImagemAberta] = useState<{ url: string; nome: string } | null>(null);
  const [menuAberto, setMenuAberto] = useState<{
    part: Part;
    top: number;
    left: number;
    anchor: HTMLButtonElement;
  } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const abrirMenu = (event: MouseEvent<HTMLButtonElement>, part: Part) => {
    const anchor = event.currentTarget;
    const rect = anchor.getBoundingClientRect();
    const menuWidth = 230;
    const menuHeight = 150;
    const spaceBelow = window.innerHeight - rect.bottom;
    const abrirAcima = spaceBelow < menuHeight + 12 && rect.top > menuHeight + 12;
    const top = abrirAcima
      ? Math.max(8, rect.top - menuHeight - 6)
      : Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - menuHeight - 8));
    const left = Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8));

    setMenuAberto({ part, top, left, anchor });
  };

  useEffect(() => {
    if (!imagemAberta) return;
    const fecharEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") setImagemAberta(null);
    };
    window.addEventListener("keydown", fecharEsc);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", fecharEsc);
      document.body.style.overflow = "";
    };
  }, [imagemAberta]);

  useEffect(() => {
    if (!menuAberto) return;

    const fecharFora = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || menuAberto.anchor.contains(target)) return;
      setMenuAberto(null);
    };
    const fecharTeclado = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuAberto(null);
    };
    const fecharAoMover = () => setMenuAberto(null);

    document.addEventListener("pointerdown", fecharFora);
    document.addEventListener("keydown", fecharTeclado);
    window.addEventListener("resize", fecharAoMover);
    document.addEventListener("scroll", fecharAoMover, true);

    return () => {
      document.removeEventListener("pointerdown", fecharFora);
      document.removeEventListener("keydown", fecharTeclado);
      window.removeEventListener("resize", fecharAoMover);
      document.removeEventListener("scroll", fecharAoMover, true);
    };
  }, [menuAberto]);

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
              {p.imageUrl ? (
                <button
                  type="button"
                  className="produto-thumb-trigger"
                  aria-label={`Ampliar foto de ${p.name}`}
                  onClick={() => setImagemAberta({ url: p.imageUrl!, nome: p.name })}
                >
                  <img className="produto-thumb" src={p.imageUrl} alt={`Foto de ${p.name}`} loading="lazy" />
                </button>
              ) : <span className="produto-thumb produto-thumb-vazio" aria-label="Sem foto">—</span>}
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
                <button
                  type="button"
                  className="menu-trigger"
                  aria-label={`Ações de ${p.name}`}
                  aria-haspopup="menu"
                  aria-expanded={menuAberto?.part.id === p.id}
                  onClick={(event) => {
                    if (menuAberto?.part.id === p.id) setMenuAberto(null);
                    else abrirMenu(event, p);
                  }}
                >
                  ⋮
                </button>
              )}
            </div>
          </div>
        );
      })}
      {menuAberto && createPortal(
        <div
          ref={menuRef}
          className="menu menu-portal-panel"
          role="menu"
          aria-label={`Ações de ${menuAberto.part.name}`}
          style={{ top: menuAberto.top, left: menuAberto.left }}
        >
          <small>Custo {brl(menuAberto.part.cost)} · margem {marginPct(menuAberto.part.price, menuAberto.part.cost).toLocaleString("pt-BR")}%</small>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const part = menuAberto.part;
              setMenuAberto(null);
              onEdit?.(part);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            Editar
          </button>
          <button
            type="button"
            role="menuitem"
            className="danger"
            onClick={() => {
              const part = menuAberto.part;
              setMenuAberto(null);
              onDelete?.(part);
            }}
          >
            Excluir
          </button>
        </div>,
        document.body
      )}
      {imagemAberta && (
        <div
          className="produto-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`Foto ampliada: ${imagemAberta.nome}`}
          onClick={() => setImagemAberta(null)}
        >
          <button type="button" className="produto-lightbox-fechar" onClick={() => setImagemAberta(null)} aria-label="Fechar imagem">×</button>
          <div className="produto-lightbox-conteudo" onClick={(event) => event.stopPropagation()}>
            <img src={imagemAberta.url} alt={`Foto ampliada de ${imagemAberta.nome}`} />
            <strong>{imagemAberta.nome}</strong>
          </div>
        </div>
      )}
    </div>
  );
}