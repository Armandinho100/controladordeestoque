import { useMemo, useRef, useState } from "react";
import { searchParts } from "../domain/search";
import { brl, marginPct, stockLevel } from "../domain/stock";
import type { Part, PaymentMethod } from "../domain/types";
import { actions, useAppState } from "../store";
import { StockBadge } from "../ui";

type Filter = "todos" | "out" | "low";
type SortBy = "alpha-asc" | "qty-asc" | "qty-desc" | "price-asc" | "price-desc" | "shelf";

const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  dinheiro: "Dinheiro",
  pix: "Pix",
  cartao: "Cartão",
};

export function Estoque() {
  const { parts, sales, movements } = useAppState();
  const [filter, setFilter] = useState<Filter>("todos");
  const [sortBy, setSortBy] = useState<SortBy>("alpha-asc");
  const [query, setQuery] = useState("");
  const [showNewForm, setShowNewForm] = useState(false);
  const [showSales, setShowSales] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Campos de cadastro rápido de nova peça
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [brand, setBrand] = useState("");
  const [barcode, setBarcode] = useState("");
  const [shelf, setShelf] = useState("");
  const [applicationText, setApplicationText] = useState("");
  const [cost, setCost] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("1");
  const [minStock, setMinStock] = useState("2");

  // Campos de edição de peça existente
  const [editName, setEditName] = useState("");
  const [editSku, setEditSku] = useState("");
  const [editBrand, setEditBrand] = useState("");
  const [editShelf, setEditShelf] = useState("");
  const [editApp, setEditApp] = useState("");
  const [editCost, setEditCost] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editStock, setEditStock] = useState("0");
  const [editMinStock, setEditMinStock] = useState("0");

  // Entrada rápida em peça existente
  const [entryPartId, setEntryPartId] = useState("");
  const [entryQty, setEntryQty] = useState("1");
  const [entryPrice, setEntryPrice] = useState("");

  const partsById = useMemo(() => new Map(parts.map((p) => [p.id, p])), [parts]);

  const counts = useMemo(() => {
    let out = 0;
    let low = 0;
    let value = 0;
    let salesTotal = 0;
    for (const p of parts) {
      const l = stockLevel(p);
      if (l === "out") out++;
      else if (l === "low") low++;
      value += p.cost * p.stock;
    }
    for (const s of sales) {
      salesTotal += s.total;
    }
    return { out, low, value, salesTotal };
  }, [parts, sales]);

  const rows = useMemo(() => {
    const base = searchParts(parts, query, { limit: 500 }).map((h) => h.part);
    const filtered = base.filter((p) => filter === "todos" || stockLevel(p) === filter);

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case "qty-asc":
          return a.stock - b.stock || a.name.localeCompare(b.name, "pt-BR");
        case "qty-desc":
          return b.stock - a.stock || a.name.localeCompare(b.name, "pt-BR");
        case "price-asc":
          return a.price - b.price || a.name.localeCompare(b.name, "pt-BR");
        case "price-desc":
          return b.price - a.price || a.name.localeCompare(b.name, "pt-BR");
        case "shelf":
          return a.shelf.localeCompare(b.shelf, "pt-BR") || a.name.localeCompare(b.name, "pt-BR");
        case "alpha-asc":
        default:
          return a.name.localeCompare(b.name, "pt-BR");
      }
    });
  }, [parts, query, filter, sortBy]);

  const startEdit = (p: Part) => {
    setEditingId(p.id);
    setShowNewForm(false);
    setEditName(p.name);
    setEditSku(p.sku);
    setEditBrand(p.brand);
    setEditShelf(p.shelf);
    setEditApp(p.applications.map((a) => [a.make, a.model].filter(Boolean).join(" ")).join(", "));
    setEditCost(String(p.cost));
    setEditPrice(String(p.price));
    setEditStock(String(p.stock));
    setEditMinStock(String(p.minStock));
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    try {
      const updated = actions.updatePart(editingId, {
        name: editName,
        sku: editSku,
        brand: editBrand,
        shelf: editShelf,
        applicationText: editApp,
        cost: Number(editCost.replace(",", ".")) || 0,
        price: Number(editPrice.replace(",", ".")) || 0,
        stock: Math.max(0, parseInt(editStock, 10) || 0),
        minStock: Math.max(0, parseInt(editMinStock, 10) || 0),
      });
      setEditingId(null);
      setFeedback(`Peça "${updated.name}" atualizada.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Erro ao salvar alteração.");
    }
  };

  const handleDelete = (p: Part) => {
    if (!confirm(`Excluir "${p.name}" (${p.sku}) do estoque?`)) return;
    actions.deletePart(p.id);
    if (editingId === p.id) setEditingId(null);
    if (entryPartId === p.id) setEntryPartId("");
    setFeedback(`Peça "${p.name}" removida.`);
  };

  const handleCreatePart = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = actions.addPart({
        name,
        sku,
        brand,
        barcode,
        shelf,
        applicationText,
        cost: Number(cost.replace(",", ".")) || 0,
        price: Number(price.replace(",", ".")) || 0,
        stock: Math.max(0, parseInt(stock, 10) || 0),
        minStock: Math.max(0, parseInt(minStock, 10) || 0),
      });
      setName("");
      setSku("");
      setBrand("");
      setBarcode("");
      setShelf("");
      setApplicationText("");
      setCost("");
      setPrice("");
      setStock("1");
      setMinStock("2");
      setShowNewForm(false);
      setFeedback(`Peça "${created.name}" cadastrada (${created.stock} un.).`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Erro ao cadastrar peça.");
    }
  };

  const handleEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!entryPartId) return;
    try {
      const qty = Math.max(1, parseInt(entryQty, 10) || 1);
      const parsedPrice = entryPrice.trim() ? Number(entryPrice.replace(",", ".")) : undefined;
      actions.addStockEntry(entryPartId, qty, parsedPrice);
      const target = parts.find((p) => p.id === entryPartId);
      setEntryQty("1");
      setEntryPrice("");
      setFeedback(`Entrada de +${qty} un. registrada em "${target?.name ?? "peça"}".`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Erro ao lançar entrada.");
    }
  };

  const handleCancelSale = (saleId: string, total: number) => {
    if (!confirm(`Cancelar venda de ${brl(total)} e devolver os itens ao estoque?`)) return;
    try {
      actions.cancelSale(saleId);
      setFeedback(`Venda de ${brl(total)} cancelada. Itens devolvidos ao estoque.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Erro ao cancelar venda.");
    }
  };

  const handleExportBackup = () => {
    const payload = JSON.stringify({ parts, sales, movements }, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `ryan-motos-backup-${stamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback("Backup JSON baixado com sucesso.");
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      actions.importBackup(text);
      setFeedback(`Backup "${file.name}" restaurado com sucesso.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Falha ao importar backup.");
    }
  };

  const handleClearAll = () => {
    if (!confirm("Limpar todas as peças, vendas e movimentações para começar do zero?")) return;
    actions.clearCatalog();
    setEditingId(null);
    setEntryPartId("");
    setFeedback("Catálogo limpo. Agora você pode protocolar as peças da loja do zero.");
  };

  return (
    <>
      <div className="cards">
        <div className="card"><span className="label">Peças cadastradas</span><span className="value">{parts.length}</span></div>
        <div className="card"><span className="label">Em falta</span><span className="value" style={{ color: "var(--out-fg)" }}>{counts.out}</span></div>
        <div className="card"><span className="label">Abaixo do mínimo</span><span className="value" style={{ color: "var(--low-fg)" }}>{counts.low}</span></div>
        <div className="card"><span className="label">Valor em estoque (custo)</span><span className="value">{brl(counts.value)}</span></div>
      </div>

      {feedback && (
        <div className="notice" style={{ background: "var(--ok-bg)", color: "var(--ok-fg)" }} role="status">
          {feedback}
        </div>
      )}

      <div className="chips">
        <button
          className="btn btn-primary"
          style={{ width: "auto", height: 44, fontSize: 14 }}
          onClick={() => {
            setEditingId(null);
            setShowNewForm((v) => !v);
          }}
        >
          {showNewForm ? "Fechar cadastro" : "+ Cadastrar peça"}
        </button>

        <label className="sr-only" htmlFor="eq">Filtrar estoque</label>
        <input
          id="eq"
          type="search"
          placeholder="Filtrar por nome, código, moto ou barras"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ height: 44, minWidth: 240, padding: "0 14px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--surface)" }}
        />

        <label className="sr-only" htmlFor="sort-estoque">Ordenar por</label>
        <select
          id="sort-estoque"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortBy)}
          style={{ height: 44, padding: "0 12px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--surface)" }}
        >
          <option value="alpha-asc">Ordem alfabética (A–Z)</option>
          <option value="qty-asc">Quantidade: menor → maior</option>
          <option value="qty-desc">Quantidade: maior → menor</option>
          <option value="price-asc">Preço: menor → maior</option>
          <option value="price-desc">Preço: maior → menor</option>
          <option value="shelf">Local / prateleira</option>
        </select>

        {(["todos", "out", "low"] as const).map((f) => (
          <button key={f} className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f === "todos" ? "Todas" : f === "out" ? "Em falta" : "Baixo"}
          </button>
        ))}
      </div>

      {editingId && (
        <form onSubmit={handleSaveEdit} className="rcard" style={{ gap: 12, borderColor: "var(--accent)" }}>
          <strong style={{ fontSize: 16 }}>Editar peça</strong>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
            <input required placeholder="Nome da peça" value={editName} onChange={(e) => setEditName(e.target.value)} style={{ height: 42, padding: "0 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)" }} />
            <input placeholder="Código / SKU" value={editSku} onChange={(e) => setEditSku(e.target.value)} style={{ height: 42, padding: "0 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)" }} />
            <input placeholder="Marca" value={editBrand} onChange={(e) => setEditBrand(e.target.value)} style={{ height: 42, padding: "0 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)" }} />
            <input placeholder="Moto / aplicação" value={editApp} onChange={(e) => setEditApp(e.target.value)} style={{ height: 42, padding: "0 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)" }} />
            <input placeholder="Local / prateleira" value={editShelf} onChange={(e) => setEditShelf(e.target.value)} style={{ height: 42, padding: "0 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)" }} />
            <input type="number" min="0" step="0.01" placeholder="Custo (R$)" value={editCost} onChange={(e) => setEditCost(e.target.value)} style={{ height: 42, padding: "0 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)" }} />
            <input required type="number" min="0" step="0.01" placeholder="Preço de venda (R$)" value={editPrice} onChange={(e) => setEditPrice(e.target.value)} style={{ height: 42, padding: "0 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)" }} />
            <input required type="number" min="0" step="1" placeholder="Saldo em estoque" value={editStock} onChange={(e) => setEditStock(e.target.value)} style={{ height: 42, padding: "0 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)" }} />
            <input type="number" min="0" step="1" placeholder="Estoque mínimo" value={editMinStock} onChange={(e) => setEditMinStock(e.target.value)} style={{ height: 42, padding: "0 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)" }} />
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button type="button" className="btn" onClick={() => setEditingId(null)}>Cancelar</button>
            <button type="submit" className="btn" style={{ background: "var(--accent)", color: "var(--on-accent)", borderColor: "var(--accent)" }}>Salvar alterações</button>
          </div>
        </form>
      )}

      {showNewForm && (
        <form onSubmit={handleCreatePart} className="rcard" style={{ gap: 12 }}>
          <strong style={{ fontSize: 16 }}>Cadastrar nova peça</strong>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
            <input required placeholder="Nome da peça (ex.: Pastilha freio)" value={name} onChange={(e) => setName(e.target.value)} style={{ height: 42, padding: "0 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)" }} />
            <input placeholder="Código / SKU (opcional)" value={sku} onChange={(e) => setSku(e.target.value)} style={{ height: 42, padding: "0 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)" }} />
            <input placeholder="Marca (ex.: Cobreq, NGK)" value={brand} onChange={(e) => setBrand(e.target.value)} style={{ height: 42, padding: "0 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)" }} />
            <input placeholder="Moto / aplicação (ex.: Titan 160)" value={applicationText} onChange={(e) => setApplicationText(e.target.value)} style={{ height: 42, padding: "0 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)" }} />
            <input placeholder="Local / prateleira (ex.: A2)" value={shelf} onChange={(e) => setShelf(e.target.value)} style={{ height: 42, padding: "0 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)" }} />
            <input placeholder="Código de barras (opcional)" value={barcode} onChange={(e) => setBarcode(e.target.value)} style={{ height: 42, padding: "0 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)" }} />
            <input type="number" min="0" step="0.01" placeholder="Custo (R$)" value={cost} onChange={(e) => setCost(e.target.value)} style={{ height: 42, padding: "0 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)" }} />
            <input required type="number" min="0" step="0.01" placeholder="Preço de venda (R$)" value={price} onChange={(e) => setPrice(e.target.value)} style={{ height: 42, padding: "0 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)" }} />
            <input required type="number" min="0" step="1" placeholder="Qtd inicial" value={stock} onChange={(e) => setStock(e.target.value)} style={{ height: 42, padding: "0 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)" }} />
            <input type="number" min="0" step="1" placeholder="Estoque mínimo" value={minStock} onChange={(e) => setMinStock(e.target.value)} style={{ height: 42, padding: "0 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)" }} />
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button type="button" className="btn" onClick={() => setShowNewForm(false)}>Cancelar</button>
            <button type="submit" className="btn" style={{ background: "var(--accent)", color: "var(--on-accent)", borderColor: "var(--accent)" }}>Salvar peça</button>
          </div>
        </form>
      )}

      <form onSubmit={handleEntry} className="rcard" style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
        <strong style={{ fontSize: 14 }}>Entrada rápida:</strong>
        <select
          value={entryPartId}
          onChange={(e) => setEntryPartId(e.target.value)}
          style={{ height: 42, minWidth: 220, flex: "1 1 220px", padding: "0 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)" }}
        >
          <option value="">Selecione uma peça...</option>
          {[...parts].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.sku}) — saldo: {p.stock}
            </option>
          ))}
        </select>
        <input
          type="number"
          min="1"
          step="1"
          placeholder="Qtd"
          value={entryQty}
          onChange={(e) => setEntryQty(e.target.value)}
          style={{ width: 84, height: 42, padding: "0 10px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)" }}
        />
        <input
          type="number"
          min="0"
          step="0.01"
          placeholder="Novo preço (opcional)"
          value={entryPrice}
          onChange={(e) => setEntryPrice(e.target.value)}
          style={{ width: 190, height: 42, padding: "0 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)" }}
        />
        <button type="submit" className="btn" style={{ width: "auto" }} disabled={!entryPartId}>Dar entrada</button>
      </form>

      {rows.length === 0 ? (
        <div className="empty">
          Nenhuma peça encontrada no catálogo atual.
          <br />
          Clique em <strong>+ Cadastrar peça</strong> para adicionar ou use <strong>Restaurar dados de exemplo</strong> abaixo.
        </div>
      ) : (
        <>
          <ul className="rcards only-mobile" aria-label="Lista de estoque">
            {rows.map((p) => {
              const appText = p.applications.map((a) => [a.make, a.model].filter(Boolean).join(" ").trim()).filter(Boolean).join(" · ");
              return (
                <li className="rcard" key={p.id}>
                  <div className="rcard-top">
                    <span className="part-name">{p.name}</span>
                    <strong style={{ fontVariantNumeric: "tabular-nums" }}>{brl(p.price)}</strong>
                  </div>
                  <div className="part-meta">
                    <span className="mono">{p.sku}</span> · {p.brand} · Local <strong className="mono">{p.shelf}</strong>
                    {appText ? ` · ${appText}` : ""}
                  </div>
                  <div className="rcard-mid">
                    <StockBadge part={p} />
                    <span className="muted" style={{ fontSize: 13 }}>Mín: {p.minStock} · Margem: {marginPct(p.price, p.cost).toLocaleString("pt-BR")}%</span>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button className="btn" style={{ flex: 1 }} onClick={() => startEdit(p)}>Editar</button>
                    <button className="btn" style={{ flex: 1, borderColor: "var(--out-fg)", color: "var(--out-fg)" }} onClick={() => handleDelete(p)}>Excluir</button>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="table-wrap only-desktop">
            <table className="t">
              <thead>
                <tr>
                  <th scope="col" style={{ width: "30%" }}>Peça</th>
                  <th scope="col" style={{ width: "10%" }}>Local</th>
                  <th scope="col" style={{ width: "16%" }}>Saldo</th>
                  <th scope="col" className="num" style={{ width: "9%" }}>Mínimo</th>
                  <th scope="col" className="num" style={{ width: "12%" }}>Preço</th>
                  <th scope="col" className="num" style={{ width: "10%" }}>Margem</th>
                  <th scope="col" className="num" style={{ width: "13%" }}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const appText = p.applications.map((a) => [a.make, a.model].filter(Boolean).join(" ").trim()).filter(Boolean).join(" · ");
                  return (
                    <tr key={p.id}>
                      <th scope="row">
                        <div className="part-name">{p.name}</div>
                        <div className="part-meta">
                          <span className="mono">{p.sku}</span> · {p.brand}
                          {appText ? ` · ${appText}` : ""}
                        </div>
                      </th>
                      <td className="mono">{p.shelf}</td>
                      <td><StockBadge part={p} /></td>
                      <td className="num">{p.minStock}</td>
                      <td className="num price">{brl(p.price)}</td>
                      <td className="num">{marginPct(p.price, p.cost).toLocaleString("pt-BR")}%</td>
                      <td className="num" style={{ whiteSpace: "nowrap" }}>
                        <button className="btn" style={{ height: 34, padding: "0 10px", fontSize: 13 }} onClick={() => startEdit(p)}>Editar</button>
                        <button className="btn" style={{ height: 34, padding: "0 10px", fontSize: 13, marginLeft: 6, borderColor: "var(--out-fg)", color: "var(--out-fg)" }} onClick={() => handleDelete(p)}>Excluir</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <section className="rcard" style={{ gap: 12 }} aria-label="Vendas registradas">
        <div className="rcard-top">
          <div>
            <strong style={{ fontSize: 16 }}>Vendas registradas ({sales.length})</strong>
            <div className="part-meta">Total vendido neste aparelho: <strong>{brl(counts.salesTotal)}</strong></div>
          </div>
          <button className="btn" style={{ width: "auto", height: 36, fontSize: 13 }} onClick={() => setShowSales((v) => !v)}>
            {showSales ? "Esconder" : "Mostrar"}
          </button>
        </div>

        {showSales && (
          sales.length === 0 ? (
            <div className="muted" style={{ fontSize: 14 }}>Nenhuma venda registrada ainda.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {sales.map((s) => {
                const hora = new Date(s.at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
                const data = new Date(s.at).toLocaleDateString("pt-BR");
                return (
                  <div
                    key={s.id}
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                      padding: "10px 12px",
                      borderRadius: 10,
                      border: "1px solid var(--border)",
                      background: "var(--bg)",
                    }}
                  >
                    <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                        <strong>{brl(s.total)}</strong>
                        <span className="badge ok">{PAYMENT_LABEL[s.payment]}</span>
                        <span className="muted" style={{ fontSize: 13 }}>{data} · {hora}</span>
                      </div>
                      <div className="part-meta">
                        {s.lines
                          .map((l) => {
                            const p = partsById.get(l.partId);
                            return `${l.qty}x ${p ? p.name : l.partId}`;
                          })
                          .join(" · ")}
                      </div>
                    </div>
                    <button
                      className="btn"
                      style={{ height: 36, padding: "0 12px", fontSize: 13, borderColor: "var(--out-fg)", color: "var(--out-fg)" }}
                      onClick={() => handleCancelSale(s.id, s.total)}
                    >
                      Cancelar venda
                    </button>
                  </div>
                );
              })}
            </div>
          )
        )}
      </section>

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        style={{ display: "none" }}
        onChange={handleImportFile}
      />

      <p className="muted" style={{ fontSize: 13 }}>
        {sales.length} vendas e {movements.length} movimentações registradas neste aparelho.{" "}
        <button className="btn" style={{ height: 36, marginLeft: 8 }} onClick={handleExportBackup}>
          Exportar backup
        </button>
        <button className="btn" style={{ height: 36, marginLeft: 8 }} onClick={() => fileInputRef.current?.click()}>
          Importar backup
        </button>
        <button className="btn" style={{ height: 36, marginLeft: 8 }} onClick={handleClearAll}>
          Limpar catálogo
        </button>
        <button className="btn" style={{ height: 36, marginLeft: 8 }} onClick={() => confirm("Voltar aos dados de exemplo? As vendas feitas aqui serão apagadas.") && actions.resetDemo()}>
          Restaurar dados de exemplo
        </button>
      </p>
    </>
  );
}