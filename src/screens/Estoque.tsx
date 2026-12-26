import { useMemo, useRef, useState } from "react";
import { searchParts } from "../domain/search";
import { stockLevel } from "../domain/stock";
import type { Part } from "../domain/types";
import { actions, useAppState } from "../store";
import { useDono } from "../papel";
import { Icon } from "../ui";
import { ChegouMercadoria } from "./ChegouMercadoria";
import { FormPeca } from "./FormPeca";
import { ListaPecas } from "./ListaPecas";

type Filtro = "todas" | "low" | "out";

export function Estoque() {
  const { parts, sales, movements } = useAppState();
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [busca, setBusca] = useState("");
  const [form, setForm] = useState<Part | "nova" | null>(null);
  const [entrada, setEntrada] = useState(false);
  const [aviso, setAviso] = useState("");
  const arquivo = useRef<HTMLInputElement>(null);
  const dono = useDono();

  const avisar = (msg: string) => {
    setAviso(msg);
    window.setTimeout(() => setAviso(""), 2500);
  };
  const baixo = parts.filter((p) => stockLevel(p) === "low").length;
  const falta = parts.filter((p) => stockLevel(p) === "out").length;

  const rows = useMemo(
    () =>
      searchParts(parts, busca, { limit: 500 })
        .map((h) => h.part)
        .filter((p) => filtro === "todas" || stockLevel(p) === filtro)
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [parts, busca, filtro],
  );

  const excluir = (p: Part) => {
    if (!confirm(`Excluir "${p.name}" do estoque?`)) return;
    try {
      actions.deletePart(p.id);
      avisar("Peça excluída");
    } catch (err) {
      avisar(err instanceof Error ? err.message : "Não foi possível excluir a peça");
    }
  };

  const exportar = () => {
    const blob = new Blob([JSON.stringify({ parts, sales, movements }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!confirm("Restaurar esta cópia? Ela substitui na nuvem o estoque e os preços atuais de todos os aparelhos, e isso não pode ser desfeito.")) return;
    try {
      actions.importBackup(await file.text());
      avisar("Backup restaurado");
    } catch (err) {
      avisar(err instanceof Error ? err.message : "Backup inválido");
    }
  };

  return (
    <>
      <div className="topo-tela">
        <h1 className="title">Estoque</h1>
        {dono && <div className="acoes">
          <button className="btn" onClick={() => setEntrada(true)} disabled={parts.length === 0}>Chegou mercadoria</button>
          <button className="pill" onClick={() => setForm("nova")}>+ Nova peça</button>
        </div>}
      </div>

      <section className="stack busca-card">
        <div className="busca-top">
          <div className="search">
            <Icon.Search />
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar peça" aria-label="Buscar peça" />
          </div>
        </div>
        <div className="chips">
          <button className="chip" aria-pressed={filtro === "todas"} onClick={() => setFiltro("todas")}>Todas {parts.length}</button>
          <button className="chip" aria-pressed={filtro === "low"} onClick={() => setFiltro("low")}>Acabando {baixo}</button>
          <button className="chip" aria-pressed={filtro === "out"} onClick={() => setFiltro("out")}>Em falta {falta}</button>
        </div>
        {rows.length === 0 ? (
          <p className="empty">{parts.length === 0 ? "Toque em + Nova peça" : "Nada encontrado"}</p>
        ) : (
          <ListaPecas rows={rows} onEdit={(p) => setForm(p)} onDelete={excluir} renderAction={dono ? undefined : () => null} />
        )}
      </section>

      {dono && <details className="options">
        <summary>⋯ Backup</summary>
        <button className="btn" onClick={exportar}>Salvar cópia</button>
        <button className="btn" onClick={() => arquivo.current?.click()}>Restaurar cópia</button>
        <input ref={arquivo} type="file" accept="application/json" hidden onChange={importar} />
      </details>}

      {form && <FormPeca part={form === "nova" ? undefined : form} onClose={() => setForm(null)} onSaved={avisar} />}
      {entrada && <ChegouMercadoria parts={parts} onClose={() => setEntrada(false)} onDone={avisar} />}
      {aviso && <div className="toast">{aviso}</div>}
    </>
  );
}
