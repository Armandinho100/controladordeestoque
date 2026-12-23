import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseEnabled = Boolean(url && anonKey);

// Sem limite de tempo, um pedido que trava (celular que dormiu, Wi-Fi que caiu)
// deixa a sincronização parada até o app ser fechado e aberto de novo.
const LIMITE_MS = 30000;

const fetchComLimite: typeof fetch = async (input, init) => {
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), LIMITE_MS);
  init?.signal?.addEventListener("abort", () => controle.abort());
  try {
    const res = await fetch(input, { ...init, cache: "no-store", signal: controle.signal });
    // lê o corpo ainda dentro do limite, para a resposta não travar pela metade
    const corpo = [204, 205, 304].includes(res.status) ? null : await res.blob();
    return new Response(corpo, { status: res.status, statusText: res.statusText, headers: res.headers });
  } finally {
    clearTimeout(timer);
  }
};

export const supabase = supabaseEnabled
  ? createClient(url!, anonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
      global: { fetch: fetchComLimite },
    })
  : null;