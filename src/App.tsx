import { useEffect, useState, useSyncExternalStore } from "react";
import { Balcao } from "./screens/Balcao";
import { Contar } from "./screens/Contar";
import { Estoque } from "./screens/Estoque";
import { supabase, supabaseEnabled } from "./supabase";
import { getStatus, onStatus, subscribeToChanges, syncNow } from "./data/sync";
import { Painel } from "./screens/Painel";
import { Vendas } from "./screens/Vendas";
import { Configuracoes } from "./screens/Configuracoes";
import { LoginScreen } from "./screens/Login";
import { Logo } from "./Logo";
import { loja } from "./loja";
import { Icon } from "./ui";
import { useDono } from "./papel";

const ROUTES = [
  { id: "balcao", label: "Balcão", icon: <Icon.Cart /> },
  { id: "estoque", label: "Estoque", icon: <Icon.Box /> },
  { id: "vendas", label: "Vendas", icon: <Icon.Receipt /> },
  { id: "painel", label: "Painel", icon: <Icon.Chart /> },
  { id: "contar", label: "Conferir", icon: <Icon.Scan /> },
  { id: "ajustes", label: "Ajustes", icon: <Icon.Nut /> },
] as const;
type RouteId = (typeof ROUTES)[number]["id"];

const fromHash = (): RouteId => {
  const hash = window.location.hash.replace("#/", "");
  return ROUTES.some((item) => item.id === hash) ? (hash as RouteId) : "balcao";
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

export function App() {
  const [rota, setRoute] = useState<RouteId>(fromHash);
  const dono = useDono();
  const menu = ROUTES.filter((item) => dono || (item.id !== "painel" && item.id !== "contar"));
  const route = menu.some((item) => item.id === rota) ? rota : "balcao";
  const online = useOnline();
  const sync = useSyncExternalStore(onStatus, getStatus);
  const [authChecked, setAuthChecked] = useState(!supabaseEnabled);
  const [authenticated, setAuthenticated] = useState(!supabaseEnabled);

  useEffect(() => {
    document.title = loja.nome;
    if (window.location.hash !== "#/balcao") window.history.replaceState(null, "", "#/balcao");
    setRoute("balcao");
  }, []);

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

  // Atualiza imediatamente via Realtime e mantém consulta periódica como contingência.
  useEffect(() => {
    if (!supabaseEnabled || !authenticated) return;
    let debounceTimer: number | undefined;
    const requestSync = () => {
      if (!navigator.onLine || document.visibilityState !== "visible") return;
      window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => { void syncNow(); }, 350);
    };
    requestSync();
    const unsubscribeRealtime = subscribeToChanges(requestSync);
    const interval = window.setInterval(requestSync, 10000);
    window.addEventListener("online", requestSync);
    document.addEventListener("visibilitychange", requestSync);
    return () => {
      window.clearTimeout(debounceTimer);
      window.clearInterval(interval);
      window.removeEventListener("online", requestSync);
      document.removeEventListener("visibilitychange", requestSync);
      unsubscribeRealtime();
    };
  }, [authenticated]);

  async function handleLogout() {
    if (!supabase) return;
    await supabase.auth.signOut();
  }

  if (!authChecked) {
    return <div className="app">
      <header className="topbar"><div className="brand"><Logo height={46} /></div></header>
      <main className="page">Carregando sessão...</main>
    </div>;
  }
  if (supabaseEnabled && !authenticated) return <LoginScreen onSuccess={() => setAuthenticated(true)} />;

  return <div className="app">
    <header className="topbar">
      <div className="brand"><Logo height={46} />{supabaseEnabled && <span className="papel">{dono ? "Dono" : "Balconista"}</span>}</div>
      <nav className="nav" aria-label="Principal">
        {menu.map((item) => <a key={item.id} href={`#/${item.id}`} aria-current={route === item.id ? "page" : undefined}>
          {item.icon}{item.label}
        </a>)}
      </nav>
      <div className="status" role="status">
        <span className={online && !sync.error ? "dot" : "dot off"} />
        <span title={sync.error ?? undefined}>
          {!online ? `Offline · ${sync.pending} para enviar`
            : sync.error ? `Erro ao sincronizar: ${sync.error}`
              : sync.pending ? `Enviando ${sync.pending}...` : "Sincronizado"}
        </span>
        {supabaseEnabled && <button type="button" className="sair" onClick={handleLogout}>Sair</button>}
      </div>
    </header>
    <main className="page">
      {route === "vendas" && <Vendas />}
      {route === "painel" && <Painel />}
      {route === "balcao" && <Balcao />}
      {route === "estoque" && <Estoque />}
      {route === "contar" && <Contar />}
      {route === "ajustes" && <Configuracoes />}
    </main>
  </div>;
}
