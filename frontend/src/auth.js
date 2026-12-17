import { useCallback, useEffect, useRef, useState } from "react";
import { initSupabase, rememberDevice } from "./lib/supabase.js";
import { loadPortal } from "./lib/api.js";
import { DEMO, isDemoAccount } from "./data/auth.js";
import { demoPortal } from "./data/patient.js";

const DEMO_KEY = "evn_demo_session";
const readDemo = () => { try { return localStorage.getItem(DEMO_KEY) === "1"; } catch { return false; } };

/** Turn Supabase errors into something a member can act on, without revealing whether an account exists. */
export function explain(e) {
  const m = e?.message || "";
  if (/invalid login credentials/i.test(m)) return { kind: "credentials", message: "That email and password don't match." };
  if (/not confirmed/i.test(m)) return { kind: "other", message: "Please confirm your email first. Check your inbox for the link we sent." };
  if (/rate limit|too many|security purposes/i.test(m)) return { kind: "other", message: "Too many attempts. Please wait a minute and try again." };
  if (/already (been )?registered|already exists/i.test(m)) return { kind: "other", message: "We couldn't create that account. If you already have one, try signing in." };
  if (/password/i.test(m) && /(least|weak|short)/i.test(m)) return { kind: "other", message: "Choose a longer password. Use at least 8 characters." };
  if (/failed to fetch|network/i.test(m)) return { kind: "other", message: "We couldn't reach the server. Check your connection and try again." };
  return { kind: "other", message: "Something went wrong. Please try again." };
}

export function useAuthState() {
  const [ready, setReady] = useState(false);
  const sbRef = useRef(null);
  const [config, setConfig] = useState({});
  const [session, setSession] = useState(null);
  const [demoIn, setDemoIn] = useState(readDemo);
  const [hold, setHoldLogin] = useState(false);          // keeps the sign-in screen up for the "Stay signed in?" step
  const [notice, setNotice] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [portal, setPortal] = useState({ status: "idle", data: null, error: "" });

  useEffect(() => {
    let off;
    (async () => {
      const { client, config: cfg } = await initSupabase();
      sbRef.current = client;
      setConfig(cfg);
      if (client) {
        const { data } = await client.auth.getSession();
        setSession(data.session);
        const sub = client.auth.onAuthStateChange((event, s) => {
          setSession(s);
          if (event === "PASSWORD_RECOVERY") setRecovery(true);
        });
        off = () => sub.data.subscription.unsubscribe();
      }
      setReady(true);
    })().catch(() => setConfig({ unavailable: true }));
    return () => off?.();
  }, []);

  const demo = ready && !sbRef.current;
  const signedIn = ready && (demo ? demoIn : !!session);
  const user = demo ? (demoIn ? { email: DEMO.email } : null) : session?.user ? { id: session.user.id, email: session.user.email } : null;

  useEffect(() => {
    if (!ready) return;
    if (demo) { setPortal(demoIn ? { status: "ready", data: demoPortal(), error: "" } : { status: "idle", data: null, error: "" }); return; }
    if (!session) { setPortal({ status: "idle", data: null, error: "" }); return; }
    let cancelled = false;
    setPortal((p) => ({ ...p, status: "loading", error: "" }));
    loadPortal(sbRef.current)
      .then((data) => !cancelled && setPortal({ status: "ready", data, error: "" }))
      .catch((e) => !cancelled && setPortal({ status: "error", data: null, error: e?.message || String(e) }));
    return () => { cancelled = true; };
  }, [ready, demo, demoIn, session?.user?.id, reloadKey]);

  const sb = () => sbRef.current;
  const getAccessToken = useCallback(async () => {
    if (!sbRef.current) return null;
    const { data } = await sbRef.current.auth.getSession();
    return data.session?.access_token ?? null;
  }, []);

  return {
    ready, demo, config, signedIn, user, notice, recovery, portal, holdLogin: hold, setHoldLogin, getAccessToken,
    clearNotice: () => setNotice(""),
    reload: () => setReloadKey((k) => k + 1),
    endRecovery: () => setRecovery(false),

    async signInPassword(email, password) {
      if (demo) { if (email.trim() && isDemoAccount(email) && password === DEMO.password) { setDemoIn(true); return {}; } return { error: explain({ message: "Invalid login credentials" }) }; }
      const { error } = await sb().auth.signInWithPassword({ email, password });
      return error ? { error: explain(error) } : {};
    },
    async resetPassword(email) {
      if (demo) return {};
      const { error } = await sb().auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
      return error && !/not found/i.test(error.message) ? { error: explain(error) } : {};
    },
    async updatePassword(password) {
      if (demo) return {};
      const { error } = await sb().auth.updateUser({ password });
      return error ? { error: explain(error) } : {};
    },
    async signUp(email, password) {
      if (demo) return { error: { kind: "other", message: "Sign-up needs the database. This preview runs in demo mode." } };
      const { data, error } = await sb().auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
      if (error) return { error: explain(error) };
      return { needsConfirm: !data.session };
    },
    keepSignedIn(remember) {
      if (demo) { try { remember ? localStorage.setItem(DEMO_KEY, "1") : localStorage.removeItem(DEMO_KEY); } catch {} return; }
      rememberDevice(remember);
    },
    async claim(memberId, dob) {
      if (demo) return { ok: true };
      const { data, error } = await sb().rpc("claim_membership", { p_member_id: memberId, p_dob: dob });
      if (error) return { ok: false, error: /too many/i.test(error.message) ? "Too many attempts. Please try again in an hour, or ask the assistant for help." : explain(error).message };
      if (data) setReloadKey((k) => k + 1);
      return { ok: !!data };
    },
    async signOut() {
      setNotice("You've been signed out.");
      setHoldLogin(false);
      try { if (demo) { setDemoIn(false); localStorage.removeItem(DEMO_KEY); } else await sb().auth.signOut(); } catch {}
      window.location.hash = "#login";
    },
  };
}
