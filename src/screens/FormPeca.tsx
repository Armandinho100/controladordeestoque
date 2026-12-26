import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import type { Part } from "../domain/types";
import { actions, useAppState } from "../store";
import { supabase } from "../supabase";
import { lerNumero } from "../domain/num";
import { textoAplicacoes } from "../domain/aplicacoes";
import { marcarFoto } from "../data/fotos";

const motos = (p?: Part) => textoAplicacoes(p?.applications ?? []).join("\n");
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

// mostra com vírgula, para lerNumero não confundir decimal com milhar (89.905 viraria 89905)
const texto = (n: number) => String(n).replace(".", ",");

/** Cadastro e edição de peça, com fotografia opcional armazenada no Supabase. */
export function FormPeca({ part, onClose, onSaved }: {
  part?: Part;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const [f, setF] = useState({
    name: part?.name ?? "", sku: part?.sku ?? "", price: part ? texto(part.price) : "", stock: part ? String(part.stock) : "1",
    brand: part?.brand ?? "", shelf: part?.shelf ?? "", cost: part ? texto(part.cost) : "", min: part ? String(part.minStock) : "2",
    taxRate: part?.taxRate == null ? "" : texto(part.taxRate), barcode: "", motos: motos(part),
  });
  const { parts } = useAppState();
  const [equivalentes, setEquivalentes] = useState<string[]>(part?.equivalentIds ?? []);
  const [stockAoAbrir] = useState(part?.stock);
  const [erro, setErro] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(part?.imageUrl ?? null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof f) => (e: ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const choosePhoto = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      setErro("Use uma imagem JPG, PNG ou WebP.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setErro("A imagem deve ter no máximo 5 MB.");
      e.target.value = "";
      return;
    }
    setErro("");
    setPhoto(file);
    setImageUrl(URL.createObjectURL(file));
    setRemovePhoto(false);
  };

  const clearPhoto = () => {
    setPhoto(null);
    setImageUrl(null);
    setRemovePhoto(true);
    if (fileRef.current) fileRef.current.value = "";
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setErro("");
    const price = lerNumero(f.price);
    const cost = lerNumero(f.cost); // vazio vira 0
    const taxRate = f.taxRate.trim() === "" ? null : lerNumero(f.taxRate);
    if (f.price.trim() === "" || !Number.isFinite(price)) return setErro("Preço inválido. Exemplo: 1.234,50");
    if (!Number.isFinite(cost)) return setErro("Custo inválido. Exemplo: 1.234,50");
    if (taxRate !== null && !(taxRate >= 0 && taxRate <= 100)) return setErro("A alíquota deve ficar entre 0 e 100.");
    setSaving(true);
    let enviada: string | undefined;
    try {
      let savedImageUrl: string | null | undefined = undefined;
      if (photo) {
        if (!supabase) throw new Error("Configure o Supabase para enviar fotos dos produtos.");
        const extension = photo.type === "image/png" ? "png" : photo.type === "image/webp" ? "webp" : "jpg";
        const filePath = `produtos/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from("product-images").upload(filePath, photo, {
          contentType: photo.type,
          cacheControl: "3600",
          upsert: false,
        });
        if (uploadError) throw new Error(`Falha ao enviar a foto: ${uploadError.message}`);
        const { data } = supabase.storage.from("product-images").getPublicUrl(filePath);
        savedImageUrl = data.publicUrl;
        enviada = data.publicUrl;
      } else if (removePhoto) {
        savedImageUrl = null;
      }

      const base = {
        name: f.name, sku: f.sku, brand: f.brand, shelf: f.shelf, cost, price,
        stock: Math.max(0, Math.floor(lerNumero(f.stock)) || 0), minStock: Math.max(0, Math.floor(lerNumero(f.min)) || 0),
        taxRate, applicationText: f.motos,
        ...(savedImageUrl !== undefined ? { imageUrl: savedImageUrl } : {}),
      };
      const saved = part ? actions.updatePart(part.id, { ...base, stockBase: stockAoAbrir }) : actions.addPart({ ...base, barcode: f.barcode });
      actions.definirEquivalentes(saved.id, equivalentes);
      onSaved(`${saved.name} salva`);
      onClose();
    } catch (err) {
      marcarFoto(enviada); // a peça não foi salva: a foto enviada fica sem uso
      setErro(err instanceof Error ? err.message : "Não foi possível salvar");
    } finally {
      setSaving(false);
    }
  };

  const campo = (k: keyof typeof f, label: string, extra: object = {}) => (
    <label className="campo-form">
      <span>{label}</span>
      <input value={f[k]} onChange={set(k)} {...extra} />
    </label>
  );

  return (
    <dialog ref={ref} className="venda form-peca" onClose={onClose}>
      <form onSubmit={submit}>
        <h2>{part ? "Editar peça" : "Nova peça"}</h2>
        <section className="foto-produto-form" aria-label="Foto do produto">
          <div className="foto-produto-preview">
            {imageUrl ? <img src={imageUrl} alt="Prévia da foto do produto" /> : <span>Sem foto</span>}
          </div>
          <div className="foto-produto-controles">
            <strong>Foto do produto</strong>
            <small>JPG, PNG ou WebP · até 5 MB</small>
            <div className="foto-produto-botoes">
              <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
                {imageUrl ? "Trocar foto" : "Adicionar foto"}
              </button>
              {imageUrl && <button type="button" className="btn btn-foto-remover" onClick={clearPhoto}>Remover</button>}
            </div>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={choosePhoto} />
          </div>
        </section>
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
          <div className="duas">{campo("taxRate", "Alíquota própria (%)", { inputMode: "decimal", placeholder: "Usar padrão da loja" })}</div>
          <small className="muted">Deixe vazio para herdar a alíquota padrão configurada pela loja.</small>
          <label className="campo-form">
            <span>Serve em (uma moto por linha)</span>
            <textarea rows={3} value={f.motos} onChange={(e) => setF({ ...f, motos: e.target.value })}
              placeholder={"Honda CG 160 2016-2024\nHonda Biz 125 2019"} />
          </label>
          <label className="campo-form">
            <span>Peças equivalentes (substituem esta)</span>
            <select value="" onChange={(e) => e.target.value && setEquivalentes([...equivalentes, e.target.value])}>
              <option value="">Escolher peça...</option>
              {parts.filter((p) => p.id !== part?.id && !equivalentes.includes(p.id)).map((p) => (
                <option key={p.id} value={p.id}>{p.name} · {p.brand}</option>
              ))}
            </select>
          </label>
          <div className="chips">
            {parts.filter((p) => equivalentes.includes(p.id)).map((p) => (
              <button type="button" className="chip" key={p.id} aria-label={`Remover ${p.name}`}
                onClick={() => setEquivalentes(equivalentes.filter((id) => id !== p.id))}>{p.name} · {p.brand} ×</button>
            ))}
          </div>
        </details>
        {erro && <p className="alerta">{erro}</p>}
        <div className="acoes">
          <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          <button type="submit" className="pill" disabled={saving}>{saving ? "Salvando..." : "Salvar"}</button>
        </div>
      </form>
    </dialog>
  );
}
