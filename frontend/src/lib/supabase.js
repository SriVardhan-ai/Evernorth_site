import { createClient } from "@supabase/supabase-js";

const FLAG = "evn_session_only";

// "Stay signed in?" decides where the session lives: localStorage (kept) or sessionStorage (until the tab closes).
const storage = {
  getItem: (k) => { try { return sessionStorage.getItem(k) ?? localStorage.getItem(k); } catch { return null; } },
  setItem: (k, v) => { try { (sessionStorage.getItem(FLAG) ? sessionStorage : localStorage).setItem(k, v); } catch {} },
  removeItem: (k) => { try { sessionStorage.removeItem(k); localStorage.removeItem(k); } catch {} },
};

export function rememberDevice(remember) {
  try {
    const from = remember ? sessionStorage : localStorage;
    const to = remember ? localStorage : sessionStorage;
    if (remember) sessionStorage.removeItem(FLAG); else sessionStorage.setItem(FLAG, "1");
    Object.keys(from).filter((k) => k.startsWith("sb-")).forEach((k) => { to.setItem(k, from.getItem(k)); from.removeItem(k); });
  } catch {}
}

let started;

/** Reads the public Supabase settings from the server, so the prebuilt site needs no rebuild. No settings means demo mode. */
export function initSupabase() {
  started ??= (async () => {
    let config = {};
    try {
      const r = await fetch("/api/config");
      if (r.ok && (r.headers.get("content-type") || "").includes("json")) config = await r.json();
    } catch {}
    if (!config.supabaseUrl || !config.anonKey) return { client: null, config };
    const client = createClient(config.supabaseUrl, config.anonKey, {
      auth: { storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
    return { client, config };
  })();
  return started;
}
