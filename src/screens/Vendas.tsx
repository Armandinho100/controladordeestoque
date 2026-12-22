import { useEffect, useRef, useState } from "react";
import { brl } from "../domain/stock";
import { barras, entre, faixa, horaDePico, maisVendidas, porPagamento, resumo, variacao, type Periodo } from "../domain/relatorio";
import { useDono } from "../papel";
import { actions, useAppState } from "../store";

const PAGAMENTO = { dinheiro: "Dinheiro", pix: "Pix", cartao: "Cartão" } as const;
const PERIODOS: { id: Periodo; rotulo: string; anterior: string }[] = [
  { id: "dia", rotulo: "Hoje", anterior: "ontem" },
  { id: "semana", rotulo: "Semana", anterior: "semana passada" },
  { id: "mes", rotulo: "Mês", anterior: "mês passado" },
];

function NumerosDoDono({ vendas, periodo, onClose, nome }: {
  vendas: ReturnType<typeof entre>; periodo: Periodo; onClose: () => void; nome: (id: string) => string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const r = resumo(vendas);
  const pg = porPagamento(vendas);
  const pico = horaDePico(vendas);
  const top = maisVendidas(vendas);
  return (
    <dialog ref={ref} className="venda sheet" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <header><h2>Números do dono</h2><button className="btn" onClick={onClose} aria-label="Fechar">✕</button></header>
      <div className="resumo">
        <div className="lucro"><small>Lucro bruto</small><b>{brl(r.lucro)}</b></div>
        <div><small>Margem</small><b>{(r.margem * 100).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%</b></div>
      </div>
      <h3>Como pagaram</h3>
      {(Object.keys(pg) as (keyof typeof pg)[]).map((k) => (
        <div className="linha-barra" key={k}>
          <span>{PAGAMENTO[k]}</span>
          <i><u style={{ width: `${r.bruto ? (pg[k] / r.bruto) * 100 : 0}%` }} /></i>
          <b>{brl(pg[k])}</b>
        </div>
      ))}
      <h3>Mais vendidas</h3>
      {top.length === 0 && <p className="muted">Sem vendas no período</p>}
      {top.map(([id, qtd]) => <div className="item-linha" key={id}><span>{nome(id)}</span><strong>{qtd} un.</strong></div>)}
      {pico !== null && <p className="muted">Horário de maior venda: {pico}h às {pico + 1}h{periodo === "dia" ? " (hoje)" : ""}</p>}
      <p className="muted">Lucro = preço vendido menos o custo da peça.</p>
    </dialog>
  );
}

export function Vendas() {
  const { sales, parts } = useAppState();
  const dono = useDono();
  const [periodo, setPeriodo] = useState<Periodo>("dia");
  const [numeros, setNumeros] = useState(false);
  const [aviso, setAviso] = useState("");
  const nome = (id: string) => parts.find((p) => p.id === id)?.name ?? "Peça excluída";

  const f = faixa(periodo);
  const lista = entre(sales, f.de, f.ate);
  const ativas = lista.filter((s) => s.status !== "cancelada");
  const r = resumo(ativas);
  const antes = resumo(entre(sales, f.anteriorDe, f.anteriorAte).filter((s) => s.status !== "cancelada"));
  const delta = variacao(r.bruto, antes.bruto);
  const grafico = barras(ativas, periodo, f);
  const maximo = Math.max(1, ...grafico.map((b) => b.total));
  const rotuloAnterior = PERIODOS.find((p) => p.id === periodo)!.anterior;

  const cancelar = (id: string, total: number) => {
    if (!confirm(`Cancelar a venda de ${brl(total)}? As peças voltam ao estoque.`)) return;
    try {
      actions.cancelSale(id);
      setAviso("Venda cancelada");
    } catch (err) {
      setAviso(err instanceof Error ? err.message : "Não foi possível cancelar");
    }
    window.setTimeout(() => setAviso(""), 2500);
  };

  return (
    <>
      <div className="topo-tela">
        <h1 className="title">Vendas</h1>
        <div className="seg" role="group" aria-label="Período">
          {PERIODOS.map((p) => (
            <button key={p.id} aria-pressed={periodo === p.id} onClick={() => setPeriodo(p.id)}>{p.rotulo}</button>
          ))}
        </div>
      </div>

      <div className="cards">
        <div className="card destaque">
          <span className="label">Venda bruta</span>
          <span className="value">{brl(r.bruto)}</span>
          {delta !== null && (
            <span className={`var ${delta >= 0 ? "up" : "down"}`}>
              {delta >= 0 ? "▲" : "▼"} {Math.abs(delta).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}% sobre {rotuloAnterior}
            </span>
          )}
        </div>
        <div className="card"><span className="label">Vendas</span><span className="value">{r.qtd}</span></div>
        <div className="card"><span className="label">Ticket médio</span><span className="value">{brl(r.ticket)}</span></div>
      </div>

      {lista.length > 0 && (
        <div className="panel">
          <div className="bars" aria-hidden="true">
            {grafico.map((b, i) => (
              <div key={i} title={brl(b.total)}>
                <span style={{ height: `${(b.total / maximo) * 100}%` }} />
                <small>{b.rotulo}</small>
              </div>
            ))}
          </div>
        </div>
      )}

      {lista.length === 0 ? (
        <p className="empty">Nenhuma venda neste período</p>
      ) : (
        <div className="planilha vendas" role="table" aria-label="Vendas do período">
          <div className="pl-row pl-head" role="row">
            <span>Quando</span><span>Peças</span><span>Pagou</span><span className="pl-preco">Total</span><span />
          </div>
          {lista.slice(0, 200).map((s) => (
            <div className="pl-row" role="row" key={s.id}>
              <span>{new Date(s.at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
              <div className="pl-nome"><strong>{s.lines.map((l) => `${l.qty}x ${nome(l.partId)}`).join(", ")}</strong></div>
              <span>{PAGAMENTO[s.payment]}</span>
              <span className="pl-preco">{brl(s.total)}</span>
              <div className="pl-acao">
                {s.status === "cancelada" ? <span className="muted">Cancelada</span> : dono && (
                  <details className="menu">
                    <summary aria-label="Ações da venda">⋮</summary>
                    <div><button className="danger" onClick={() => cancelar(s.id, s.total)}>Cancelar venda</button></div>
                  </details>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {dono && (
        <button className="fab" onClick={() => setNumeros(true)} aria-label="Mais números sobre as vendas" title="Mais números">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2.2" /><circle cx="12" cy="12" r="2.2" /><circle cx="12" cy="19" r="2.2" /></svg>
        </button>
      )}
      {numeros && <NumerosDoDono vendas={ativas} periodo={periodo} nome={nome} onClose={() => setNumeros(false)} />}
      {aviso && <div className="toast">{aviso}</div>}
    </>
  );
}