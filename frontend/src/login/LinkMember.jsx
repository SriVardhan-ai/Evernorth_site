import { useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { useSite } from "../context.jsx";

/** Shown after sign-in when this login isn't linked to a member record yet. */
export default function LinkMember() {
  const { auth, setOpen } = useSite();
  const [memberId, setMemberId] = useState("");
  const [dob, setDob] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!/^EVN-[A-Za-z]{2}-\d{5}$/.test(memberId.trim())) return setError("Enter your member ID the way it appears on your card, for example EVN-SL-48213.");
    if (!dob) return setError("Enter your date of birth.");
    setBusy(true); setError("");
    const res = await auth.claim(memberId.trim(), dob);
    setBusy(false);
    if (!res.ok) setError(res.error || "We couldn't match those details. Check your member ID and date of birth, or ask the assistant for help.");
  };

  return (
    <div className="login">
      <div className="login-wrap">
        <div className="lcard">
          <ShieldCheck size={32} className="lbig" />
          <h1>Link your membership</h1>
          <p className="lsub">Signed in as {auth.user?.email}. Enter your member ID and date of birth so we can show you your own records.</p>
          <form onSubmit={submit} noValidate>
            <div className="field">
              <label className="sr" htmlFor="lm">Member ID</label>
              <input id="lm" value={memberId} onChange={(e) => { setMemberId(e.target.value); setError(""); }} placeholder="Member ID, e.g. EVN-SL-48213" autoComplete="off" autoFocus />
            </div>
            <div className="field">
              <label className="sr" htmlFor="ld">Date of birth</label>
              <input id="ld" type="date" value={dob} onChange={(e) => { setDob(e.target.value); setError(""); }} aria-label="Date of birth" />
            </div>
            {error && <p className="lerr" role="alert">{error}</p>}
            <div className="lactions spread">
              <button type="button" className="lbtn secondary" onClick={() => auth.signOut()}>Sign out</button>
              <button type="submit" className="lbtn primary" disabled={busy}>{busy ? <Loader2 size={18} className="spin" /> : "Link"}</button>
            </div>
          </form>
          <p className="llinks">Need help? <button type="button" className="llink" onClick={() => setOpen(true)}>Chat with our assistant</button></p>
        </div>
      </div>
    </div>
  );
}
