import { useEffect, useState } from "react";
import { Balcao } from "./screens/Balcao";
import { Contar } from "./screens/Contar";
import { Estoque } from "./screens/Estoque";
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

export function App() {
  const [route, setRoute] = useState<RouteId>(fromHash);
  const online = useOnline();
  useEffect(() => {
    const onHash = () => setRoute(fromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark"><Icon.Nut size={24} /></div>
          [NOME DO APP]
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
