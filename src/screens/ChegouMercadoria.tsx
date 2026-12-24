import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Part } from "../domain/types";
import { actions } from "../store";
import { lerNumero } from "../domain/num";

export function ChegouMercadoria({ parts, onClose, onDone }: {
  parts: Part[];
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const [partId, setPartId] = useState("");
  const [qty, setQty] = useState(1);
  const [price, setPrice] = useState("");
  const [erro, setErro] = useState("");
  const sorted = [...parts].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    try {
      const novo = price.trim() ? lerNumero(price) : undefined;
      if (novo !== undefined && !(novo > 0)) return setErro("Preço inválido. Exemplo: 1.234,50");
      actions.addStockEntry(partId, qty, novo);
      onDone(`+${qty} ${parts.find((p) => p.id === partId)?.name ?? ""}`);
      onClose();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível dar entrada");
    }
  };

  return (
    <dialog ref={ref} className="venda" onClose={onClose}>
      <form onSubmit={submit}>
        <h2>Chegou mercadoria</h2>
        <label className="campo-form">
          <span>Peça</span>
          <select value={partId} onChange={(e) => setPartId(e.target.value)} required>
            <option value="" />
            {sorted.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.sku}</option>)}
          </select>
        </label>
        <div className="stepper">
          <button type="button" onClick={() => setQty(Math.max(1, qty - 1))} aria-label="Menos">−</button>
          <b>{qty}</b>
          <button type="button" onClick={() => setQty(qty + 1)} aria-label="Mais">+</button>
        </div>
        <label className="campo-form">
          <span>Novo preço R$ (se mudou)</span>
          <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" />
        </label>
        {erro && <p className="alerta">{erro}</p>}
        <div className="acoes">
          <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          <button type="submit" className="pill" disabled={!partId}>Dar entrada</button>
        </div>
      </form>
    </dialog>
  );
}
