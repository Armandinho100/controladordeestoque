import { useEffect, useMemo, useRef, useState } from "react";
import { suggestCompanions } from "../domain/companions";
import { findInStockEquivalent, searchParts } from "../domain/search";
import { brl, InsufficientStockError } from "../domain/stock";
import type { Part, PaymentMethod } from "../domain/types";
import { actions, useAppState } from "../store";
import { Icon, StockBadge } from "../ui";
import { ConfirmarVenda } from "./ConfirmarVenda";

const PAYMENTS: { id: PaymentMethod; label: string }[] = [
  { id: "dinheiro", label: "Dinheiro" },
  { id: "pix", label: "Pix" },
  { id: "cartao", label: "Cartão" },
];

function formatApplications(part: Part): string {
  const text = part.applications
    .map((a) => [a.make, a.model, a.engine].filter(Boolean).join(" ").trim())
    .filter(Boolean)
    .join(" · ");
  return text;
}

export function Balcao() {
  const { parts, cart } = useAppState();
  const [query, setQuery] = useState("");
  const [onlyStock, setOnlyStock] = useState(false);
  const [payment, setPayment] = useState<PaymentMethod>("pix");
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [confirming, setConfirming] = useState(false);

  const hits = useMemo(() => searchParts(parts, query, { onlyInStock: onlyStock }), [parts, query, onlyStock]);
  const lines = useMemo(
    () =>
      Object.entries(cart)
        .map(([id, qty]) => ({ part: parts.find((p) => p.id === id), qty }))
        .filter((l): l is { part: NonNullable<typeof l.part>; qty: number } => !!l.part && l.qty > 0),
    [cart, parts],
  );
  const total = lines.reduce((s, l) => s + l.part.price * l.qty, 0);
  const units = lines.reduce((s, l) => s + l.qty, 0);
  const suggestions = useMemo(() => suggestCompanions(cart, parts), [cart, parts]);

  /** Botão da linha: adiciona, ou leva ao equivalente quando a peça falta. */
  const actionFor = (part: (typeof parts)[number], addClass = "") => {
    if (part.stock > 0) {
      const full = (cart[part.id] ?? 0) >= part.stock;
      return (
        <button className={`btn ${addClass}`} disabled={full} onClick={() => actions.addToCart(part.id)}>
          <Icon.Plus />
          {full ? "No limite" : "Adicionar"}
        </button>
      );
    }
    const equiv = findInStockEquivalent(part, parts);
    return (
      <button className="btn btn-dashed" disabled={!equiv} onClick={() => equiv && setQuery(equiv.sku)}>
        {equiv ? "Ver equivalente em estoque" : "Sem equivalente"}
      </button>
    );
  };

  const finalize = () => {
    if (lines.length > 0) setConfirming(true);
  };
  const confirmSale = (prices: Record<string, number>) => {
    setConfirming(false);
    try {
      const sale = actions.finalizeSale(payment, prices);
      setToast({ text: `Venda de ${brl(sale.total)} concluída. Estoque atualizado.` });
    } catch (e) {
      setToast({ text: e instanceof InsufficientStockError ? e.message : "Não foi possível concluir a venda.", error: true });
    }
  };
  const finalizeRef = useRef(finalize);
  finalizeRef.current = finalize;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA)$/.test(e.target.tagName);
      if (e.key === "/" && !typing) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      } else if (e.key === "F4") {
        e.preventDefault();
        finalizeRef.current();
      } else if (e.key === "Escape" && document.activeElement === inputRef.current) {
        setQuery("");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <div className="balcao">
      <section className="stack" aria-label="Busca de peças">
        <div className="stack" style={{ gap: 8 }}>
          <label htmlFor="q" className="muted" style={{ fontSize: 13, fontWeight: 600 }}>
            Buscar peça, moto, código OEM ou código de barras
          </label>
          <div className="search">
            <Icon.Search />
            <input
              id="q"
              ref={inputRef}
              type="search"
              autoFocus
              autoComplete="off"
              placeholder="ex.: pastilha titan 160"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                // Leitor de código de barras USB digita o código e envia Enter.
                if (e.key === "Enter" && hits.length === 1 && hits[0].part.stock > 0) {
                  actions.addToCart(hits[0].part.id);
                  setQuery("");
                }
              }}
            />
            <span className="kbd" aria-hidden="true">/</span>
          </div>
        </div>

        <div className="chips">
          <button className="chip" aria-pressed={onlyStock} onClick={() => setOnlyStock((v) => !v)}>
            Só com saldo
          </button>
          <span className="muted" style={{ marginLeft: "auto", fontSize: 13 }} aria-live="polite">
            {hits.length} {hits.length === 1 ? "resultado" : "resultados"}
          </span>
        </div>

        {parts.length === 0 ? (
          <div className="empty">
            Nenhuma peça cadastrada ainda.
            <br />
            Vá na aba <strong>Estoque</strong> para cadastrar as primeiras peças da loja.
          </div>
        ) : hits.length === 0 ? (
          <div className="empty">
            Nada encontrado para “{query}”.
            <br />
            Tente só o nome da peça, a moto ou parte do código.
          </div>
        ) : (
          <>
          <ul className="rcards only-mobile" aria-label="Resultados">
            {hits.map(({ part }) => {
              const equiv = part.stock <= 0 ? findInStockEquivalent(part, parts) : undefined;
              const appLabel = formatApplications(part);
              return (
                <li className="rcard" key={part.id}>
                  <div className="rcard-top">
                    <span className="part-name">{part.name}</span>
                    <strong style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{brl(part.price)}</strong>
                  </div>
                  <div className="part-meta">
                    <span className="mono">{part.sku}</span> · {part.brand}
                    {appLabel ? ` · ${appLabel}` : ""}
                  </div>
                  <div className="rcard-mid">
                    <StockBadge part={part} />
                    {part.stock > 0 ? (
                      <span className="muted" style={{ fontSize: 13 }}>Prateleira <strong className="mono" style={{ color: "var(--text)" }}>{part.shelf}</strong></span>
                    ) : equiv ? (
                      <span className="equiv" style={{ margin: 0 }}>Equivalente: {equiv.sku}</span>
                    ) : null}
                  </div>
                  {actionFor(part, "add")}
                </li>
              );
            })}
          </ul>
          <div className="table-wrap only-desktop">
            <table className="t">
              <thead>
                <tr>
                  <th scope="col" style={{ width: "38%" }}>Peça</th>
                  <th scope="col" style={{ width: "11%" }}>Local</th>
                  <th scope="col" style={{ width: "18%" }}>Saldo</th>
                  <th scope="col" className="num" style={{ width: "14%" }}>Preço</th>
                  <th scope="col" style={{ width: "19%" }}><span className="sr-only">Ação</span></th>
                </tr>
              </thead>
              <tbody>
                {hits.map(({ part }) => {
                  const equiv = part.stock <= 0 ? findInStockEquivalent(part, parts) : undefined;
                  const appLabel = formatApplications(part);
                  return (
                    <tr key={part.id}>
                      <th scope="row">
                        <div className="part-name">{part.name}</div>
                        <div className="part-meta">
                          <span className="mono">{part.sku}</span> · {part.brand}
                          {appLabel ? ` · ${appLabel}` : ""}
                        </div>
                        {equiv && <div className="equiv">Equivalente em estoque: {equiv.name} ({equiv.sku})</div>}
                      </th>
                      <td className="mono">{part.stock > 0 ? part.shelf : "—"}</td>
                      <td><StockBadge part={part} /></td>
                      <td className="num price">{brl(part.price)}</td>
                      <td className="num">{actionFor(part)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>

      <aside className="cart" aria-label="Venda atual">
        <div className="cart-head">
          <h2>Venda atual</h2>
          <span className="muted" style={{ fontSize: 13 }}>{units === 1 ? "1 item" : `${units} itens`}</span>
        </div>

        {lines.length === 0 ? (
          <div className="muted" style={{ padding: "32px 20px", textAlign: "center", lineHeight: 1.5 }}>
            Nenhum item na venda.
            <br />
            Busque uma peça e toque em Adicionar.
          </div>
        ) : (
          lines.map(({ part, qty }) => (
            <div className="line" key={part.id}>
              <div className="line-row">
                <div className="part-name" style={{ fontSize: 14 }}>{part.name}</div>
                <strong style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{brl(part.price * qty)}</strong>
              </div>
              <div className="line-row">
                <span className="muted mono" style={{ fontSize: 12 }}>{part.sku} · {part.brand}</span>
                <div className="qty">
                  <button aria-label={`Diminuir ${part.name}`} onClick={() => actions.decFromCart(part.id)}>−</button>
                  <span>{qty}</span>
                  <button aria-label={`Aumentar ${part.name}`} disabled={qty >= part.stock} onClick={() => actions.addToCart(part.id)}>+</button>
                </div>
              </div>
            </div>
          ))
        )}

        {suggestions.length > 0 && (
          <div className="suggest">
            <h3>Quem leva isso costuma levar</h3>
            <div className="chips">
              {suggestions.map((s) => (
                <button key={s.id} className="chip" onClick={() => actions.addToCart(s.id)}>
                  + {s.name.split(" ").slice(0, 3).join(" ")} · {brl(s.price)}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="cart-foot">
          <div className="total">
            <span className="muted">Total</span>
            <strong>{brl(total)}</strong>
          </div>
          <div className="pay" role="group" aria-label="Forma de pagamento">
            {PAYMENTS.map((p) => (
              <button key={p.id} aria-pressed={payment === p.id} onClick={() => setPayment(p.id)}>{p.label}</button>
            ))}
          </div>
          <button className="btn btn-primary" disabled={lines.length === 0} onClick={finalize}>
            Finalizar venda <span className="kbd">F4</span>
          </button>
          {lines.length > 0 && (
            <button className="btn" style={{ borderColor: "var(--border)" }} onClick={() => actions.clearCart()}>
              Limpar venda
            </button>
          )}
        </div>
      </aside>

      {confirming && lines.length > 0 && (
        <ConfirmarVenda
          lines={lines}
          payment={PAYMENTS.find((p) => p.id === payment)?.label ?? payment}
          onConfirm={confirmSale}
          onClose={() => setConfirming(false)}
        />
      )}

      {toast && (
        <div className={toast.error ? "toast error" : "toast"} role="status">
          {toast.text}
        </div>
      )}
    </div>
  );
}
