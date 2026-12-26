import { useState, type FormEvent } from "react";
import { actions, useAppState } from "../store";
import { lerNumero } from "../domain/num";
import { supabase } from "../supabase";
import { useDono, useEmail } from "../papel";
import { Equipe } from "./Equipe";

export function Configuracoes() {
  const dono = useDono();
  const email = useEmail();
  const { taxRate } = useAppState();
  const [value, setValue] = useState(String(taxRate).replace(".", ","));
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  const save = (e: FormEvent) => {
    e.preventDefault();
    const parsed = lerNumero(value);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
      setError(true);
      setMessage("Informe uma alíquota entre 0 e 100%.");
      return;
    }
    try {
      actions.setTaxRate(parsed);
      setValue(String(parsed).replace(".", ","));
      setError(false);
      setMessage("Alíquota padrão salva.");
    } catch (err) {
      setError(true);
      setMessage(err instanceof Error ? err.message : "Não foi possível salvar.");
    }
  };

  return (
    <section className="card config-card">
      <div className="section-head">
        <div><span className="eyebrow">ADRIAN MOTOS</span><h1>Configurações</h1></div>
      </div>
      {dono && <>
      <form onSubmit={save} className="config-form">
        <h2>Tributação</h2>
        <p className="muted">Defina a alíquota estimada padrão da loja. Ela será aplicada às peças que não tiverem uma alíquota própria.</p>
        <label className="campo-form"><span>Alíquota padrão (%)</span><input inputMode="decimal" value={value} onChange={e => setValue(e.target.value)} placeholder="Ex.: 6" /></label>
        <p className="muted">O imposto é estimado sobre o valor da venda e já está considerado dentro do preço cobrado. Não será acrescentado ao total do cliente.</p>
        {message && <p className={error ? "alerta" : "sucesso"} role="status">{message}</p>}
        <button className="btn btn-primary" type="submit">Salvar alíquota</button>
      </form>
      <div className="config-note"><strong>Alíquota por peça</strong><p className="muted">No cadastro ou edição de uma peça, abra “Mais detalhes” e preencha “Alíquota própria (%)”. Deixe vazio para usar a alíquota padrão da loja.</p></div>
      </>}
      {dono && supabase && <Equipe />}
      {supabase && (
        <div className="config-note">
          <strong>Conta</strong>
          <p>Você entrou como <strong>{dono ? "Dono" : "Balconista"}</strong><br />{email}</p>
          <p className="muted">A alíquota padrão vale só para este aparelho.</p>
          <button type="button" className="btn" onClick={() => void supabase?.auth.signOut()}>Sair da conta</button>
        </div>
      )}
      <div className="config-note"><strong>Importante</strong><p className="muted">O cálculo é gerencial e estimado. A tributação efetiva depende do regime tributário, produto e operação da empresa. Confirme a alíquota aplicável com a contabilidade.</p></div>
    </section>
  );
}
