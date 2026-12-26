// Gestão de balconistas. Roda no servidor da Vercel: a chave secreta nunca vai para o aparelho.
import { createClient } from "@supabase/supabase-js";

const BLOQUEIO = "876000h"; // cerca de 100 anos

export default async function handler(req: any, res: any) {
  const url = process.env.VITE_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const falha = (codigo: number, erro: string) => res.status(codigo).json({ erro });
  if (!url || !chave) return falha(500, "Falta configurar SUPABASE_SERVICE_ROLE_KEY na Vercel.");

  const admin = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
  const token = String(req.headers.authorization ?? "").replace("Bearer ", "");
  const { data: quem } = await admin.auth.getUser(token);
  if (quem?.user?.app_metadata?.role !== "dono") return falha(403, "Só o dono pode gerenciar a equipe.");

  if (req.method === "GET") {
    const { data, error } = await admin.auth.admin.listUsers({ perPage: 200 });
    if (error) return falha(400, error.message);
    return res.status(200).json({
      equipe: data.users.map((u: any) => ({
        id: u.id,
        email: u.email,
        nome: u.user_metadata?.nome ?? "",
        dono: u.app_metadata?.role === "dono",
        bloqueado: Boolean(u.banned_until && Date.parse(u.banned_until) > Date.now()),
        ultimoAcesso: u.last_sign_in_at ?? null,
      })),
    });
  }
  if (req.method !== "POST") return falha(405, "Método não permitido.");

  const { acao, id, nome, email, senha } = req.body ?? {};
  const senhaCurta = typeof senha !== "string" || senha.length < 8;

  if (acao === "criar") {
    if (!email || senhaCurta) return falha(400, "Informe o e-mail e uma senha com 8 caracteres ou mais.");
    const { error } = await admin.auth.admin.createUser({
      email, password: senha, email_confirm: true,
      user_metadata: { nome: String(nome ?? "").trim() },
      app_metadata: { role: "balconista" },
    });
    return error ? falha(400, error.message) : res.status(200).json({ ok: true });
  }

  const { data: alvo } = await admin.auth.admin.getUserById(String(id));
  if (!alvo?.user) return falha(404, "Usuário não encontrado.");
  if (alvo.user.app_metadata?.role === "dono") return falha(403, "A conta do dono não pode ser alterada aqui.");

  if (acao === "senha" && senhaCurta) return falha(400, "A senha precisa de 8 caracteres ou mais.");
  const mudanca = acao === "bloquear" ? { ban_duration: BLOQUEIO }
    : acao === "liberar" ? { ban_duration: "none" }
      : acao === "senha" ? { password: senha }
        : null;
  if (!mudanca) return falha(400, "Ação inválida.");
  const { error } = await admin.auth.admin.updateUserById(alvo.user.id, mudanca);
  return error ? falha(400, error.message) : res.status(200).json({ ok: true });
}
