import { useState, type FormEvent } from "react";
import { supabase } from "../supabase";
import { Logo } from "../Logo";

export function LoginScreen({ onSuccess }: { onSuccess: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setError(null);
    setLoading(true);
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authError) {
        console.error(authError);
        setError(authError.message);
      } else {
        onSuccess();
      }
    } catch {
      setError("Não foi possível conectar ao servidor de login.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <Logo size={38} />
          <span className="brand-name">Ryan<em>motos</em></span>
        </div>
      </header>
      <main className="page" style={{ display: "grid", placeItems: "center", minHeight: "75vh" }}>
        <form
          onSubmit={handleSubmit}
          style={{
            width: "100%",
            maxWidth: 380,
            padding: 24,
            borderRadius: 12,
            border: "1px solid rgba(255,255,255,0.12)",
            background: "rgba(255,255,255,0.03)",
            display: "grid",
            gap: 14,
          }}
        >
          <div style={{ display: "grid", gap: 4 }}>
            <h1 style={{ margin: 0, fontSize: "1.25rem" }}>Entrar no sistema</h1>
            <p style={{ margin: 0, opacity: 0.75, fontSize: "0.9rem" }}>
              Acesse com sua conta para sincronizar o estoque na nuvem.
            </p>
          </div>

          <label style={{ display: "grid", gap: 6, fontSize: "0.9rem" }}>
            E-mail
            <input
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={{
                padding: "10px 12px",
                borderRadius: 8,
                border: "1px solid rgba(255,255,255,0.18)",
                background: "rgba(0,0,0,0.25)",
                color: "inherit",
              }}
            />
          </label>

          <label style={{ display: "grid", gap: 6, fontSize: "0.9rem" }}>
            Senha
            <input
              type="password"
              required
              autoComplete="current-password"
              placeholder="Digite sua senha"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{
                padding: "10px 12px",
                borderRadius: 8,
                border: "1px solid rgba(255,255,255,0.18)",
                background: "rgba(0,0,0,0.25)",
                color: "inherit",
              }}
            />
          </label>

          {error && (
            <div style={{ color: "#ff6b6b", fontSize: "0.88rem" }} role="alert">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              padding: "11px 14px",
              borderRadius: 8,
              border: 0,
              fontWeight: 600,
              cursor: loading ? "wait" : "pointer",
            }}
          >
            {loading ? "Entrando..." : "Entrar"}
          </button>
        </form>
      </main>
    </div>
  );
}

