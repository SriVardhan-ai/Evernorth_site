import { Mic, MessageSquare } from "lucide-react";
import Orb, { orbStateOf } from "./Orb.jsx";
import { useSite } from "../context.jsx";
import { SUGGESTIONS } from "../data/plans.js";

export default function Hero() {
  const { assistant: a, setOpen, ask } = useSite();
  const live = a.status === "connected";
  const caption = !live
    ? "Tap the orb to start"
    : a.agentState === "speaking" ? "Speaking"
    : a.agentState === "thinking" || a.awaiting ? "Thinking"
    : a.voiceOn ? "Listening" : "Chat is open";

  return (
    <section className="hero" id="top">
      <div className="wrap hero-grid">
        <div className="hero-copy">
          <h1>Health cover you can talk to.</h1>
          <p className="lede">
            Ask about plans, check your policy, or sort out a claim. Say it out loud or type it, and the
            assistant answers from Evernorth's own plan documents.
          </p>
          <div className="hero-cta">
            <button className="btn btn-signal" onClick={() => setOpen(true)}>Talk to the assistant</button>
            <a className="btn btn-outline-light" href="#plans">Compare plans</a>
          </div>
        </div>

        <div className="hero-orbcard">
          <button className="orb-btn" onClick={() => setOpen(true)} aria-label="Open the assistant">
            <Orb state={orbStateOf(a)} level={a.level} size={170} />
          </button>
          <p className="orb-caption" aria-live="polite">{caption}</p>
          <ul className="chips-hero" aria-label="Questions to try">
            {SUGGESTIONS.map((q) => (
              <li key={q}><button onClick={() => ask(q)}>{q}</button></li>
            ))}
          </ul>
          <p className="orb-modes"><Mic size={14} /> voice <span>or</span> <MessageSquare size={14} /> chat</p>
        </div>
      </div>
    </section>
  );
}
