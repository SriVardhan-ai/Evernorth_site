import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { useSite } from "../context.jsx";
import { SUGGESTIONS } from "../data/plans.js";

export default function ChatBody({ chips = SUGGESTIONS, onEnd, fill }) {
  const { assistant: a, auth, setOpen, queued, setQueued } = useSite();
  const [text, setText] = useState("");
  const list = useRef(null);
  useEffect(() => { if (list.current) list.current.scrollTop = list.current.scrollHeight; }, [a.messages]);
  if (!auth.signedIn || auth.demo) return <div className="p-start">
    <h3>Member chat</h3>
    {auth.demo ? <p>Chat needs a connected Supabase account. This preview uses local sample records.</p> :
      <a className="btn btn-signal" href="#login" onClick={() => setOpen(false)}>Sign in to chat</a>}
  </div>;
  function send(q) { a.sendMessage(q); setQueued(null); setText(""); }
  return <div className={fill ? "chatbody fill" : "chatbody"}>
    <div className="p-bar">Member chat<button className="end" onClick={() => { a.disconnect(); onEnd?.(); }}>Clear</button></div>
    <div className="p-list" ref={list} aria-live="polite">
      {!a.messages.length && <p>Ask about your latest lab results, claims, risk level or policy.</p>}
      {a.messages.map((m,i) => <div key={i} className={"msg "+m.who} style={{whiteSpace:"pre-line"}}>{m.text}</div>)}
      {a.awaiting && <p>Checking your records…</p>}
    </div>
    {(queued || !a.messages.length) && <ul className="chips row">{(queued ? [queued] : chips).map(q =>
      <li key={q}><button onClick={() => send(q)}>{q}</button></li>)}</ul>}
    <form className="p-form" onSubmit={e => { e.preventDefault(); send(text); }}>
      <input aria-label="Message" maxLength={500} placeholder="Type your question" value={text} onChange={e => setText(e.target.value)} />
      <button className="send" disabled={a.awaiting || !text.trim()} aria-label="Send"><Send size={18}/></button>
    </form>
  </div>;
}
