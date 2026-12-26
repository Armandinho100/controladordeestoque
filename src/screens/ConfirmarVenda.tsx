import { useDono } from "../papel";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { brl, round2 } from "../domain/stock";
import type { Part } from "../domain/types";
import { lerNumero } from "../domain/num";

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
  // total digitado pelo funcionário (ou vindo do %); null = soma das peças
  const dono = useDono();
  const [novoTotal, setNovoTotal] = useState<number | null>(null);
  // texto do campo que está sendo digitado, para não reformatar no meio da digitação
  const [digitando, setDigitando] = useState<{ campo: "pct" | "total"; texto: string } | null>(null);
  useEffect(() => { ref.current?.showModal(); }, []);

  const unitarios = lines.map((l) => ({ ...l, price: lerNumero(values[l.part.id] ?? "") }));
  const soma = round2(unitarios.reduce((t, i) => t + (i.price || 0) * i.qty, 0));
  const tabela = round2(lines.reduce((t, l) => t + l.part.price * l.qty, 0));
  const total = novoTotal ?? soma;
  const fator = soma > 0 ? total / soma : 1;
  // a diferença é dividida entre as peças, então o total registrado é exatamente o mostrado
  const items = unitarios.map((i) => ({ ...i, price: i.price * fator }));
  const valid = total > 0 && items.every((i) => Number.isFinite(i.price) && i.price > 0);

  // negativo = desconto, positivo = acréscimo, sempre sobre o preço de tabela
  const variacao = tabela > 0 ? Math.round((total / tabela - 1) * 10000) / 100 : 0;
  const pctTexto = `${variacao > 0 ? "+" : ""}${variacao.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}`;
  const totalTexto = total.toFixed(2).replace(".", ",");

  const mudarPct = (texto: string) => {
    setDigitando({ campo: "pct", texto });
    const limpo = texto.replace("%", "").trim();
    const n = lerNumero(limpo.replace(/^[+-]/, ""));
    if (limpo === "" || !Number.isFinite(n)) return setNovoTotal(null);
    // número sem sinal é desconto (o teclado do celular não tem o "-")
    setNovoTotal(round2(tabela * (limpo.startsWith("+") ? 1 + n / 100 : 1 - n / 100)));
  };

  const mudarTotal = (texto: string) => {
    setDigitando({ campo: "total", texto });
    const n = lerNumero(texto.trim());
    setNovoTotal(texto.trim() !== "" && Number.isFinite(n) ? round2(n) : null);
  };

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
    if (valid) onConfirm(Object.fromEntries(items.map((i) => [i.part.id, i.price])));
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
              {dono && i.price > 0 && i.price < i.part.cost && <small className="alerta">Abaixo do custo</small>}
            </span>
            <span className="campo">
              R$
              <input
                inputMode="decimal"
                value={values[i.part.id] ?? ""}
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  setValues({ ...values, [i.part.id]: e.target.value });
                  setNovoTotal(null);
                }}
                aria-label={`Preço vendido por unidade de ${i.part.name}`}
              />
            </span>
          </label>
        ))}
        <div className="venda-item">
          <span className="campo">
            <input
              inputMode="decimal"
              value={digitando?.campo === "pct" ? digitando.texto : pctTexto}
              onFocus={(e) => e.target.select()}
              onChange={(e) => mudarPct(e.target.value)}
              onBlur={() => setDigitando(null)}
              aria-label="Desconto ou acréscimo em porcentagem"
            />
            %
          </span>
          <span className="campo">
            R$
            <input
              inputMode="decimal"
              value={digitando?.campo === "total" ? digitando.texto : totalTexto}
              onFocus={(e) => e.target.select()}
              onChange={(e) => mudarTotal(e.target.value)}
              onBlur={() => setDigitando(null)}
              aria-label="Valor total da venda"
            />
          </span>
        </div>
        <div className="resumo">
          <div><small>Total · {payment}</small><b>{brl(total)}</b></div>
          {dono && <>
            <div><small>Imposto estimado (incluído no preço)</small><b>{brl(estimatedTax)}</b></div>
            <div className={profit < 0 ? "prejuizo" : "lucro"}>
              <small>{profit < 0 ? "Prejuízo" : "Lucro"}</small><b>{brl(Math.abs(profit))}</b>
            </div>
          </>}
        </div>
        <div className="acoes">
          <button type="button" className="btn" onClick={onClose}>Voltar</button>
          <button type="submit" className="pill" disabled={!valid}>Confirmar venda</button>
        </div>
      </form>
    </dialog>
  );
}
