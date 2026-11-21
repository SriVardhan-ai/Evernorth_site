import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ChevronRight, Eye, EyeOff, KeyRound, LifeBuoy, Loader2, Lock, MailCheck, MessageSquare, UserPlus } from "lucide-react";
import { DEMO, kindOf } from "../data/auth.js";
import { useSite } from "../context.jsx";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const Logo = () => (
  <a className="llogo" href="#top" aria-label="Evernorth, back to the website">
    <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="#0C7B80" /><path d="M20 8 L28 28 L20 23 L12 28 Z" fill="#fff" /></svg>
    Evernorth
  </a>
);
const slide = { initial: { opacity: 0, x: 30 }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -30 }, transition: { duration: 0.14 } };

export default function Login() {
  const { auth, setOpen } = useSite();
  const demo = auth.demo;
  const showHint = demo || auth.config.demoHint;
  const [step, setStep] = useState(auth.recovery ? "newpassword" : "identify");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [idHelp, setIdHelp] = useState(false);
  const alive = useRef(true);
  const inputRef = useRef(null);

  useEffect(() => () => { alive.current = false; }, []);
  useEffect(() => { inputRef.current?.focus(); }, [step]);
  useEffect(() => { if (auth.recovery) setStep("newpassword"); }, [auth.recovery]);

  const go = (s) => { setError(null); setStep(s); };
  const fail = (e) => { setError(e); };

  const submitIdentity = (e) => {
    e.preventDefault();
    auth.clearNotice();
    const v = email.trim();
    if (!v) return setError(demo ? "Enter your email, phone number, or member ID." : "Enter your email address.");
    if (demo ? !kindOf(v) : !EMAIL.test(v)) return setError(demo ? "That doesn't look like an email, a 10-digit phone number, or a member ID like EVN-SL-48213." : "That doesn't look like an email address. Check it and try again.");
    go("password");
  };

  const submitPassword = async (e) => {
    e.preventDefault();
    if (!password) return setError("Enter the password for your account.");
    setBusy(true); auth.setHoldLogin(true);
    const { error: err } = await auth.signInPassword(email.trim(), password);
    if (!alive.current) return;
    setBusy(false);
    if (err) { auth.setHoldLogin(false); setPassword(""); return setError(err); }
    go("stay");
  };

  const finish = async (remember) => {
    auth.keepSignedIn(remember);
    setStep("signing");
    await sleep(700);
    if (!alive.current) return;
    auth.setHoldLogin(false);
    if (window.location.hash === "#login") window.location.hash = "#portal";
  };

  const sendReset = async (e) => {
    e.preventDefault();
    if (!EMAIL.test(email.trim())) return setError("Enter the email address for your account so we know where to send instructions.");
    setBusy(true);
    const { error: err } = await auth.resetPassword(email.trim());
    if (!alive.current) return;
    setBusy(false);
    err ? setError(err) : go("forgotSent");
  };

  const submitSignup = async (e) => {
    e.preventDefault();
    if (!EMAIL.test(email.trim())) return setError({ message: "Enter a valid email address." });
    if (password.length < 8) return setError({ message: "Choose a password with at least 8 characters." });
    setBusy(true); auth.setHoldLogin(true);
    const res = await auth.signUp(email.trim(), password);
    if (!alive.current) return;
    setBusy(false);
    if (res.error) { auth.setHoldLogin(false); return setError(res.error); }
    if (res.needsConfirm) { auth.setHoldLogin(false); return go("signupDone"); }
    go("stay");
  };

  const submitNewPassword = async (e) => {
    e.preventDefault();
    if (password.length < 8) return setError({ message: "Choose a password with at least 8 characters." });
    setBusy(true);
    const { error: err } = await auth.updatePassword(password);
    if (!alive.current) return;
    setBusy(false);
    if (err) return setError(err);
    auth.endRecovery();
    finish(true);
  };

  const fillDemo = () => {
    if (["identify", "forgot", "signup"].includes(step)) setEmail(DEMO.email);
    if (step === "password") { setPassword(DEMO.password); setShow(true); }
    setError(null);
  };
  const demoLabel = { identify: "Fill in the demo account", forgot: "Fill in the demo account", password: "Fill in the demo password" }[step];

  const Back = ({ to = "identify" }) => (
    <button type="button" className="lback" onClick={() => go(to)} aria-label="Back"><ArrowLeft size={18} /><span>{step === "password" ? email.trim() : "Back"}</span></button>
  );
  const message = error ? (typeof error === "string" ? error : error.message) : "";
  const Err = () => message ? (
    <p className="lerr" role="alert" id="lerr">
      {message}{error?.kind === "credentials" && <> <button type="button" className="llink" onClick={() => go("forgot")}>Reset your password</button> if you can't remember it.</>}
    </p>
  ) : null;
  const Eye_ = () => (
    <button type="button" className="eye" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
  );

  return (
    <div className="login">
      <div className="login-wrap">
        <div className="lcard">
          <Logo />
          <AnimatePresence mode="wait" initial={false}>
            {step === "identify" && (
              <motion.form key="identify" {...slide} onSubmit={submitIdentity} noValidate>
                {auth.notice && <p className="lnotice" role="status">{auth.notice}</p>}
                <h1>Sign in</h1>
                <p className="lsub">to your Evernorth member portal</p>
                <div className="field">
                  <label className="sr" htmlFor="lid">{demo ? "Email, phone, or member ID" : "Email"}</label>
                  <input id="lid" ref={inputRef} type={demo ? "text" : "email"} value={email} onChange={(e) => { setEmail(e.target.value); setError(null); }}
                    placeholder={demo ? "Email, phone, or member ID" : "Email"} autoComplete="username" aria-invalid={!!message} aria-describedby={message ? "lerr" : undefined} />
                </div>
                <Err />
                <p className="llinks">No account? <button type="button" className="llink" onClick={() => go("signup")}>Create one!</button></p>
                <p className="llinks"><button type="button" className="llink" onClick={() => go("help")}>Can't access your account?</button></p>
                <div className="lactions"><button className="lbtn primary" type="submit">Next</button></div>
              </motion.form>
            )}

            {step === "password" && (
              <motion.form key="password" {...slide} onSubmit={submitPassword} noValidate>
                <Back />
                <h1>Enter password</h1>
                <div className="field">
                  <label className="sr" htmlFor="lpw">Password</label>
                  <input id="lpw" ref={inputRef} type={show ? "text" : "password"} value={password} placeholder="Password" autoComplete="current-password"
                    onChange={(e) => { setPassword(e.target.value); setError(null); }} onKeyUp={(e) => setCaps(e.getModifierState?.("CapsLock") || false)}
                    aria-invalid={!!message} aria-describedby={message ? "lerr" : undefined} />
                  <Eye_ />
                </div>
                {caps && <p className="lhint warn"><Lock size={14} /> Caps Lock is on.</p>}
                <Err />
                <p className="llinks"><button type="button" className="llink" onClick={() => go("forgot")}>Forgot password?</button></p>
                <div className="lactions"><button className="lbtn primary" type="submit" disabled={busy}>{busy ? <Loader2 size={18} className="spin" /> : "Sign in"}</button></div>
              </motion.form>
            )}

            {step === "stay" && (
              <motion.div key="stay" {...slide}>
                <h1>Stay signed in?</h1>
                <p className="lsub">Do this to reduce the number of times you are asked to sign in on this device.</p>
                <div className="lactions spread">
                  <button className="lbtn secondary" onClick={() => finish(false)}>No</button>
                  <button className="lbtn primary" onClick={() => finish(true)} autoFocus>Yes</button>
                </div>
              </motion.div>
            )}

            {step === "signing" && (
              <motion.div key="signing" {...slide} className="lsigning" role="status">
                <Loader2 size={34} className="spin" />
                <h1>Signing you in…</h1>
                <p className="lsub">Getting your portal ready.</p>
              </motion.div>
            )}

            {step === "forgot" && (
              <motion.form key="forgot" {...slide} onSubmit={sendReset} noValidate>
                <Back />
                <h1>Reset your password</h1>
                <p className="lsub">Enter your email and we'll send instructions.</p>
                <div className="field">
                  <label className="sr" htmlFor="lfid">Email</label>
                  <input id="lfid" ref={inputRef} type="email" value={email} placeholder="Email" aria-invalid={!!message} onChange={(e) => { setEmail(e.target.value); setError(null); }} />
                </div>
                <Err />
                <div className="lactions"><button className="lbtn primary" type="submit" disabled={busy}>{busy ? <Loader2 size={18} className="spin" /> : "Send instructions"}</button></div>
              </motion.form>
            )}

            {step === "forgotSent" && (
              <motion.div key="sent" {...slide}>
                <MailCheck size={36} className="lbig" />
                <h1>Check your inbox</h1>
                <p className="lsub">If there is an account for {email.trim()}, we've sent instructions to reset the password. It can take a few minutes.</p>
                <div className="lactions"><button className="lbtn primary" onClick={() => { setPassword(""); go("identify"); }}>Back to sign in</button></div>
              </motion.div>
            )}

            {step === "newpassword" && (
              <motion.form key="newpw" {...slide} onSubmit={submitNewPassword} noValidate>
                <h1>Choose a new password</h1>
                <p className="lsub">Use at least 8 characters.</p>
                <div className="field">
                  <label className="sr" htmlFor="lnp">New password</label>
                  <input id="lnp" ref={inputRef} type={show ? "text" : "password"} value={password} placeholder="New password" autoComplete="new-password" aria-invalid={!!message}
                    onChange={(e) => { setPassword(e.target.value); setError(null); }} />
                  <Eye_ />
                </div>
                <Err />
                <div className="lactions"><button className="lbtn primary" type="submit" disabled={busy}>{busy ? <Loader2 size={18} className="spin" /> : "Save and sign in"}</button></div>
              </motion.form>
            )}

            {step === "signup" && (
              <motion.form key="signup" {...slide} onSubmit={submitSignup} noValidate>
                <Back />
                <UserPlus size={30} className="lbig" />
                <h1>Create your account</h1>
                <p className="lsub">Next you'll link it to your member record with your member ID and date of birth.</p>
                <div className="field">
                  <label className="sr" htmlFor="lse">Email</label>
                  <input id="lse" ref={inputRef} type="email" value={email} placeholder="Email" autoComplete="email" onChange={(e) => { setEmail(e.target.value); setError(null); }} />
                </div>
                <div className="field">
                  <label className="sr" htmlFor="lsp">Password</label>
                  <input id="lsp" type={show ? "text" : "password"} value={password} placeholder="Password (at least 8 characters)" autoComplete="new-password"
                    onChange={(e) => { setPassword(e.target.value); setError(null); }} />
                  <Eye_ />
                </div>
                <Err />
                <div className="lactions"><button className="lbtn primary" type="submit" disabled={busy}>{busy ? <Loader2 size={18} className="spin" /> : "Create account"}</button></div>
              </motion.form>
            )}

            {step === "signupDone" && (
              <motion.div key="signupdone" {...slide}>
                <MailCheck size={36} className="lbig" />
                <h1>Confirm your email</h1>
                <p className="lsub">We sent a link to {email.trim()}. Open it, then come back here to sign in. You'll link your member ID after you sign in.</p>
                <div className="lactions"><button className="lbtn primary" onClick={() => { setPassword(""); go("identify"); }}>Back to sign in</button></div>
              </motion.div>
            )}

            {step === "help" && (
              <motion.div key="help" {...slide}>
                <Back />
                <h1>Can't access your account?</h1>
                <ul className="lrows">
                  <li><button type="button" onClick={() => go("forgot")}><KeyRound size={20} /><span><b>I forgot my password</b><small>We'll send reset instructions.</small></span><ChevronRight size={18} /></button></li>
                  <li>
                    <button type="button" aria-expanded={idHelp} onClick={() => setIdHelp(!idHelp)}><LifeBuoy size={20} /><span><b>I forgot my member ID</b><small>It's printed on your insurance card.</small></span><ChevronRight size={18} /></button>
                    {idHelp && <p className="lnote">Look for a code like <b>EVN-SL-48213</b> on the front of your card. You need it once, to link your account.</p>}
                  </li>
                  <li><button type="button" onClick={() => setOpen(true)}><MessageSquare size={20} /><span><b>Chat with our assistant</b><small>Ask for help with signing in.</small></span><ChevronRight size={18} /></button></li>
                </ul>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {showHint && (
          <div className="ldemo">
            <span>{demo ? "Student demo with no database connected. Nothing is sent anywhere." : "Demo accounts are enabled on this site."}<br />
              Account <b>{DEMO.email}</b> · password <b>{DEMO.password}</b></span>
            {demoLabel && <button type="button" className="lbtn secondary" onClick={fillDemo}>{demoLabel}</button>}
          </div>
        )}
        <p className="lfoot">© 2026 Demo project. Not the Evernorth Health Services website.</p>
      </div>
    </div>
  );
}
