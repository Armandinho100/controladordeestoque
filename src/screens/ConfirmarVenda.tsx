import { useEffect, useRef, useState, type FormEvent } from "react";
import { brl, round2 } from "../domain/stock";
import type { Part } from "../domain/types";

const num = (v: string) => Number(v.includes(",") ? v.replace(/\./g, "").replace(",", ".") : v);

export function ConfirmarVenda({ lines, payment, onConfirm, onClose, defaultTaxRate = 0 }: {
  lines: { part: Part; qty: number }[];
  payment: string;
  onConfirm: (prices: Record<string, number>) => void;
  onClose: () => void;
  defaultTaxRate?: number;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(lines.map((l) => [l.part.id, l.part.price.toFixed(2).replace(".", ",")])),
  );
  const [desconto, setDesconto] = useState("");
  useEffect(() => { ref.current?.showModal(); }, []);

  const pct = num(desconto);
  const pctValido = Number.isFinite(pct) && pct >= 0 && pct < 100;
  const fator = pctValido ? 1 - pct / 100 : 1;
  // o desconto entra no preço de cada peça, então total, lucro e relatórios já saem corretos
  const items = lines.map((l) => ({ ...l, price: round2(num(values[l.part.id] ?? "") * fator) }));
  const valid = pctValido && items.every((i) => Number.isFinite(i.price) && i.price > 0);
  const total = round2(items.reduce((t, i) => t + (i.price || 0) * i.qty, 0));
  const estimatedTax = round2(items.reduce((t, i) => {
    const rate = i.part.taxRate == null ? (defaultTaxRate ?? 0) : i.part.taxRate;
    return t + (i.price || 0) * i.qty * rate / 100;
  }, 0));
  const profit = round2(items.reduce((t, i) => {
    const rate = i.part.taxRate == null ? (defaultTaxRate ?? 0) : i.part.taxRate;
    return t + ((i.price || 0) - i.part.cost) * i.qty - (i.price || 0) * i.qty * rate / 100;
  }, 0));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (valid) onConfirm(Object.fromEntries(items.map((i) => [i.part.id, round2(i.price)])));
  };

  return (
    <dialog ref={ref} className="venda" onClose={onClose}>
      <form onSubmit={submit}>
        <h2>Confirmar venda</h2>
        {items.map((i) => (
          <label className="venda-item" key={i.part.id}>
            <span>
              <strong>{i.qty}x {i.part.name}</strong>
              <small>Tabela {brl(i.part.price)}</small>
              {i.price > 0 && i.price < i.part.cost && <small className="alerta">Abaixo do custo</small>}
            </span>
            <span className="campo">
              R$
              <input
                inputMode="decimal"
                value={values[i.part.id] ?? ""}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setValues({ ...values, [i.part.id]: e.target.value })}
                aria-label={`Preço vendido por unidade de ${i.part.name}`}
              />
            </span>
          </label>
        ))}
        <label className="venda-item">
          <span className="campo">
            <input
              inputMode="decimal"
              placeholder="0"
              value={desconto}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setDesconto(e.target.value)}
              aria-label="Desconto em porcentagem sobre o total"
            />
            %
          </span>
          {pctValido ? <strong>{brl(total)}</strong> : <small className="alerta">Desconto inválido</small>}
        </label>
        <div className="resumo">
          <div><small>Total · {payment}</small><b>{brl(total)}</b></div>
          <div><small>Imposto estimado (incluído no preço)</small><b>{brl(estimatedTax)}</b></div>
          <div className={profit < 0 ? "prejuizo" : "lucro"}>
            <small>{profit < 0 ? "Prejuízo" : "Lucro"}</small><b>{brl(Math.abs(profit))}</b>
          </div>
        </div>
        <div className="acoes">
          <button type="button" className="btn" onClick={onClose}>Voltar</button>
          <button type="submit" className="pill" disabled={!valid}>Confirmar venda</button>
        </div>
      </form>
    </dialog>
  );
}