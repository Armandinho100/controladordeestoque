import { useState, type FormEvent } from "react";
import { supabase } from "../supabase";

interface Membro {
  id: string; email: string; nome: string; dono: boolean;
  bloqueado: boolean; ultimoAcesso: string | null;
}

async function chamar(corpo?: object) {
  const { data } = await supabase!.auth.getSession();
  const res = await fetch("/api/equipe", {
    method: corpo ? "POST" : "GET",
    headers: { Authorization: `Bearer ${data.session?.access_token}`, "Content-Type": "application/json" },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json) throw new Error(json?.erro ?? "Não foi possível falar com o servidor.");
  return json;
}

export function Equipe() {
  const [equipe, setEquipe] = useState<Membro[] | null>(null);
  const [form, setForm] = useState({ nome: "", email: "", senha: "" });
  const [aviso, setAviso] = useState<{ texto: string; erro?: boolean } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const executar = async (corpo: object | undefined, sucesso = "") => {
    setOcupado(true);
    setAviso(null);
    try {
      if (corpo) await chamar(corpo);
      setEquipe((await chamar()).equipe);
      if (sucesso) setAviso({ texto: sucesso });
      return true;
    } catch (err) {
      setAviso({ texto: err instanceof Error ? err.message : "Falhou", erro: true });
      return false;
    } finally {
      setOcupado(false);
    }
  };

  const criar = async (e: FormEvent) => {
    e.preventDefault();
    if (await executar({ acao: "criar", ...form }, "Balconista criado")) setForm({ nome: "", email: "", senha: "" });
  };

  const novaSenha = (m: Membro) => {
    const senha = prompt(`Nova senha para ${m.nome || m.email} (8 caracteres ou mais):`);
    if (senha) void executar({ acao: "senha", id: m.id, senha }, "Senha alterada");
  };

  const alternar = (m: Membro) => {
    if (!m.bloqueado && !confirm(`Bloquear o acesso de ${m.nome || m.email}?`)) return;
    void executar({ acao: m.bloqueado ? "liberar" : "bloquear", id: m.id }, m.bloqueado ? "Acesso liberado" : "Acesso bloqueado");
  };

  const campo = (k: keyof typeof form, label: string, extra: object) => (
    <label className="campo-form">
      <span>{label}</span>
      <input value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} {...extra} />
    </label>
  );

  return (
    <details className="config-note equipe" onToggle={(e) => { if (e.currentTarget.open && !equipe) void executar(undefined); }}>
      <summary><strong>Equipe</strong></summary>
      {aviso && <p className={aviso.erro ? "alerta" : "sucesso"} role="status">{aviso.texto}</p>}
      {!equipe && ocupado && <p className="muted">Carregando...</p>}
      {equipe?.map((m) => (
        <div className="membro" key={m.id}>
          <div>
            <strong>{m.nome || m.email}</strong>
            <small className="muted">
              {m.email} · {m.dono ? "Dono" : m.bloqueado ? "Bloqueado" : "Balconista"}
              {m.ultimoAcesso ? ` · entrou em ${new Date(m.ultimoAcesso).toLocaleDateString("pt-BR")}` : " · nunca entrou"}
            </small>
          </div>
          {!m.dono && (
            <div className="membro-acoes">
              <button type="button" className="btn" disabled={ocupado} onClick={() => novaSenha(m)}>Nova senha</button>
              <button type="button" className="btn" disabled={ocupado} onClick={() => alternar(m)}>{m.bloqueado ? "Liberar" : "Bloquear"}</button>
            </div>
          )}
        </div>
      ))}
      <form onSubmit={criar} className="config-form">
        <h3>Novo balconista</h3>
        {campo("nome", "Nome", { required: true })}
        {campo("email", "E-mail", { type: "email", required: true, autoCapitalize: "none" })}
        {campo("senha", "Senha (8 ou mais)", { type: "password", required: true, minLength: 8, autoComplete: "new-password" })}
        <button className="btn btn-primary" type="submit" disabled={ocupado}>Criar login</button>
      </form>
    </details>
  );
}
