import { useEffect, useMemo, useRef, useState } from "react";
import { suggestCompanions } from "../domain/companions";
import { findInStockEquivalent, searchParts } from "../domain/search";
import { brl, InsufficientStockError } from "../domain/stock";
import type { PaymentMethod } from "../domain/types";
import { actions, useAppState } from "../store";
import { Icon } from "../ui";
import { ListaPecas } from "./ListaPecas";
import { ConfirmarVenda } from "./ConfirmarVenda";

const PAYMENTS: { id: PaymentMethod; label: string }[] = [
  { id: "dinheiro", label: "Dinheiro" },
  { id: "pix", label: "Pix" },
  { id: "cartao", label: "Cartão" },
];

export function Balcao() {
  const { parts, cart, taxRate } = useAppState();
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
          <span className="txt">{full ? "No limite" : "Adicionar"}</span>
        </button>
      );
    }
    const equiv = findInStockEquivalent(part, parts);
    return (
      <button className="btn btn-dashed" disabled={!equiv} onClick={() => equiv && setQuery(equiv.sku)}>
        <span className="txt">{equiv ? "Ver equivalente" : "Sem equivalente"}</span>
        <span className="ico">{equiv ? "⇄" : "–"}</span>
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
      const message = e instanceof Error ? e.message : String(e);
      setToast({ text: e instanceof InsufficientStockError ? e.message : `Falha ao finalizar: ${message}`, error: true });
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
      <section className="stack busca-card" aria-label="Busca de peças">
        <div className="busca-top">
          <div className="search">
            <Icon.Search />
            <input
              id="q"
              aria-label="Buscar peça, moto, código OEM ou código de barras"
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
          <ListaPecas rows={hits.map((h) => h.part)} renderAction={(p) => actionFor(p)} />
        )}
      </section>

      <aside className="cart" aria-label="Venda atual">
        <div className="cart-head">
          <h2>Venda atual</h2>
          <span className="muted" style={{ fontSize: 13 }}>{units === 1 ? "1 item" : `${units} itens`}</span>
        </div>

        {lines.map(({ part, qty }) => (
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
          ))}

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
          defaultTaxRate={taxRate}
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