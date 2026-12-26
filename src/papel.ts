// Papel do usuário, definido no Supabase (app_metadata.role). Sem perfil = balconista.
import { useSyncExternalStore } from "react";
import { supabase, supabaseEnabled } from "./supabase";

let dono = !supabaseEnabled;
let email = "";
const ouvintes = new Set<() => void>();
supabase?.auth.onAuthStateChange((_evento, sessao) => {
  dono = sessao?.user.app_metadata?.role === "dono";
  email = sessao?.user.email ?? "";
  ouvintes.forEach((avisar) => avisar());
});

const assinar = (avisar: () => void) => {
  ouvintes.add(avisar);
  return () => { ouvintes.delete(avisar); };
};

export const useDono = () => useSyncExternalStore(assinar, () => dono);
export const useEmail = () => useSyncExternalStore(assinar, () => email);
