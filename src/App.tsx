import { FormEvent, useEffect, useState } from "react";
import { Balcao } from "./screens/Balcao";
import { Contar } from "./screens/Contar";
import { Estoque } from "./screens/Estoque";
import { supabase, supabaseEnabled } from "./supabase";
import { pullFromCloud } from "./store";
import { Icon } from "./ui";

const ROUTES = [
  { id: "balcao", label: "Balcão", icon: <Icon.Cart /> },
  { id: "estoque", label: "Estoque", icon: <Icon.Box /> },
  { id: "contar", label: "Contar", icon: <Icon.Scan /> },
] as const;
type RouteId = (typeof ROUTES)[number]["id"];

const fromHash = (): RouteId => {
  const h = window.location.hash.replace("#/", "");
  return ROUTES.some((r) => r.id === h) ? (h as RouteId) : "balcao";
};

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

function LoginScreen({ onSuccess }: { onSuccess: () => void }) {
  const [email, setEmail] = useState("armandofurtado3@gmail.com");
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
          <div className="brand-mark"><Icon.Nut size={24} /></div>
          Ryan motos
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

export function App() {
  const [route, setRoute] = useState<RouteId>(fromHash);
  const online = useOnline();
  const [authChecked, setAuthChecked] = useState(!supabaseEnabled);
  const [authenticated, setAuthenticated] = useState(!supabaseEnabled);

  useEffect(() => {
    const onHash = () => setRoute(fromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (!supabaseEnabled || !supabase) {
      setAuthenticated(true);
      setAuthChecked(true);
      return;
    }

    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setAuthenticated(Boolean(data.session));
      setAuthChecked(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setAuthenticated(Boolean(session));
      setAuthChecked(true);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // Busca os dados da nuvem ao entrar, ao voltar para o app e a cada 10 segundos
  useEffect(() => {
    if (!supabaseEnabled || !authenticated) return;
    const sync = () => {
      if (document.visibilityState === "visible" && navigator.onLine) void pullFromCloud();
    };
    sync();
    const timer = window.setInterval(sync, 10000);
    window.addEventListener("focus", sync);
    window.addEventListener("online", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", sync);
      window.removeEventListener("online", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [authenticated]);

  async function handleLogout() {
    if (!supabase) return;
    await supabase.auth.signOut();
  }

  if (!authChecked) {
    return (
      <div className="app">
        <header className="topbar">
          <div className="brand">
            <div className="brand-mark"><Icon.Nut size={24} /></div>
            Ryan motos
          </div>
        </header>
        <main className="page">Carregando sessão...</main>
      </div>
    );
  }

  if (supabaseEnabled && !authenticated) {
    return <LoginScreen onSuccess={() => setAuthenticated(true)} />;
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark"><Icon.Nut size={24} /></div>
          Ryan motos
        </div>
        <nav className="nav" aria-label="Principal">
          {ROUTES.map((r) => (
            <a key={r.id} href={`#/${r.id}`} aria-current={route === r.id ? "page" : undefined}>
              {r.icon}
              {r.label}
            </a>
          ))}
        </nav>
        <div className="status" role="status">
          <span className={online ? "dot" : "dot off"} />
          {online ? "Online" : "Offline · salvando neste aparelho"}
          {supabaseEnabled && (
            <button
              type="button"
              onClick={handleLogout}
              style={{
                marginLeft: 8,
                padding: "4px 10px",
                borderRadius: 6,
                border: "1px solid rgba(255,255,255,0.18)",
                background: "transparent",
                color: "inherit",
                cursor: "pointer",
                fontSize: "0.8rem",
              }}
            >
              Sair
            </button>
          )}
        </div>
      </header>
      <main className="page">
        {route === "balcao" && <Balcao />}
        {route === "estoque" && <Estoque />}
        {route === "contar" && <Contar />}
      </main>
    </div>
  );
}