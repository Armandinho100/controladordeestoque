import { useState } from "react";
import { brl } from "../domain/stock";
import { actions, useAppState } from "../store";

const PAGAMENTO = { dinheiro: "Dinheiro", pix: "Pix", cartao: "Cartão" } as const;

export function Vendas() {
  const { sales, parts } = useAppState();
  const [aviso, setAviso] = useState("");
  const nome = (id: string) => parts.find((p) => p.id === id)?.name ?? "Peça excluída";

  const cancelar = (id: string, total: number) => {
    if (!confirm(`Cancelar a venda de ${brl(total)}? As peças voltam ao estoque.`)) return;
    try {
      actions.cancelSale(id);
      setAviso("Venda cancelada");
      window.setTimeout(() => setAviso(""), 2500);
    } catch (err) {
      setAviso(err instanceof Error ? err.message : "Não foi possível cancelar");
    }
  };

  return (
    <>
      <h1 className="title">Vendas</h1>
      {sales.length === 0 ? (
        <p className="empty">Nenhuma venda ainda</p>
      ) : (
        <div className="planilha vendas" role="table" aria-label="Vendas registradas">
          <div className="pl-row pl-head" role="row">
            <span>Quando</span><span>Peças</span><span>Pagou</span><span className="pl-preco">Total</span><span />
          </div>
          {sales.slice(0, 200).map((s) => (
            <div className="pl-row" role="row" key={s.id}>
              <span>{new Date(s.at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
              <div className="pl-nome">
                <strong>{s.lines.map((l) => `${l.qty}x ${nome(l.partId)}`).join(", ")}</strong>
              </div>
              <span>{PAGAMENTO[s.payment]}</span>
              <span className="pl-preco">{brl(s.total)}</span>
              <div className="pl-acao">
                <details className="menu">
                  <summary aria-label="Ações da venda">⋮</summary>
                  <div><button className="danger" onClick={() => cancelar(s.id, s.total)}>Cancelar venda</button></div>
                </details>
              </div>
            </div>
          ))}
        </div>
      )}
      {aviso && <div className="toast">{aviso}</div>}
    </>
  );
}
