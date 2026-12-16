import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import type { Part } from "../domain/types";
import { actions } from "../store";

const num = (v: string) => Number(v.replace(",", ".")) || 0;
const motos = (p?: Part) => p?.applications.map((a) => [a.make, a.model].filter(Boolean).join(" ")).join(", ") ?? "";

/** Cadastro e edição de peça: só o essencial à vista, o resto em "Mais detalhes". */
export function FormPeca({ part, onClose, onSaved }: {
  part?: Part;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const [f, setF] = useState({
    name: part?.name ?? "", sku: part?.sku ?? "", price: part ? String(part.price) : "", stock: part ? String(part.stock) : "1",
    brand: part?.brand ?? "", shelf: part?.shelf ?? "", cost: part ? String(part.cost) : "", min: part ? String(part.minStock) : "2",
    barcode: "", motos: motos(part),
  });
  const [erro, setErro] = useState("");
  const set = (k: keyof typeof f) => (e: ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    try {
      const base = {
        name: f.name, sku: f.sku, brand: f.brand, shelf: f.shelf, cost: num(f.cost), price: num(f.price),
        stock: Math.max(0, parseInt(f.stock, 10) || 0), minStock: Math.max(0, parseInt(f.min, 10) || 0),
        applicationText: f.motos,
      };
      const saved = part ? actions.updatePart(part.id, base) : actions.addPart({ ...base, barcode: f.barcode });
      onSaved(`${saved.name} salva`);
      onClose();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível salvar");
    }
  };

  const campo = (k: keyof typeof f, label: string, extra: object = {}) => (
    <label className="campo-form">
      <span>{label}</span>
      <input value={f[k]} onChange={set(k)} {...extra} />
    </label>
  );

  return (
    <dialog ref={ref} className="venda" onClose={onClose}>
      <form onSubmit={submit}>
        <h2>{part ? "Editar peça" : "Nova peça"}</h2>
        {campo("name", "Nome", { autoFocus: true, required: true })}
        <div className="duas">
          {campo("sku", "Código")}
          {campo("price", "Preço R$", { inputMode: "decimal", required: true })}
        </div>
        {campo("stock", "Quantidade", { inputMode: "numeric" })}
        <details className="mais">
          <summary>Mais detalhes</summary>
          <div className="duas">{campo("brand", "Marca")}{campo("shelf", "Local")}</div>
          <div className="duas">{campo("cost", "Custo R$", { inputMode: "decimal" })}{campo("min", "Avisar abaixo de", { inputMode: "numeric" })}</div>
          {!part && campo("barcode", "Código de barras")}
          {campo("motos", "Serve em (motos)", { placeholder: "CG 160, Titan 150" })}
        </details>
        {erro && <p className="alerta">{erro}</p>}
        <div className="acoes">
          <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          <button type="submit" className="pill">Salvar</button>
        </div>
      </form>
    </dialog>
  );
}
