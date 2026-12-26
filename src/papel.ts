// Papel do usuário, definido no Supabase (app_metadata.role). Sem perfil = balconista.
import { useSyncExternalStore } from "react";
import { supabase, supabaseEnabled } from "./supabase";

let dono = !supabaseEnabled;
const ouvintes = new Set<() => void>();
supabase?.auth.onAuthStateChange((_evento, sessao) => {
  dono = sessao?.user.app_metadata?.role === "dono";
  ouvintes.forEach((avisar) => avisar());
});

export const useDono = () =>
  useSyncExternalStore(
    (avisar) => { ouvintes.add(avisar); return () => { ouvintes.delete(avisar); }; },
    () => dono,
  );
