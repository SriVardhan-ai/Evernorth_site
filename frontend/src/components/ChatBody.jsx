import { useEffect, useRef, useState } from "react";
import { ArrowUp, ArrowUpRight, FlaskConical, Receipt, HeartPulse, ShieldCheck, RotateCcw, Sparkles } from "lucide-react";
import { useSite } from "../context.jsx";
import { labRows } from "../lib/labChat.js";

const starters = [
  [FlaskConical,"Latest lab report","Show my latest lab report"],
  [Receipt,"Recent claims","Show my recent claims"],
  [HeartPulse,"Risk level","Show my risk level"],
  [ShieldCheck,"My policy","Show my policy"],
];

function Reply({ text, source, explain }) {
  if (source) return <div className="chat-answer">
    <Reply text={text} />
    {source !== text && <details>
      <summary>View source records</summary>
      <Reply text={source} />
    </details>}
    {explain && <button className="explain" onClick={explain}>Explain in plain English <ArrowUpRight size={15}/></button>}
  </div>;
  const rows = labRows(text);
  if (!rows.length) return <div className="msg agent">{text}</div>;
  return <article className="lab-reply">
    <header><b>Lab results</b><a href="#portal-labs">View report <ArrowUpRight size={14}/></a></header>
    <time dateTime={rows[0].date}>{new Date(rows[0].date+"T00:00:00").toLocaleDateString("en-GB",{dateStyle:"long"})}</time>
    {rows.map(({name,status,value,trend},i) => <div className="result-line" key={i}>
      <span>{name}</span><b>{value}</b>
      <span className={/above|below/.test(status) ? "flagged" : ""}>{status === "range incomplete" ? "Partial range" : status}</span>
      <span>{trend || "—"}</span>
    </div>)}
    {explain && <button className="explain" onClick={explain}>Explain in plain English <ArrowUpRight size={15}/></button>}
  </article>;
}

export default function ChatBody({ onEnd, fill, portal }) {
  const { assistant: a, auth, setOpen, queued, setQueued } = useSite();
  const [text, setText] = useState("");
  const list = useRef(null);
  const input = useRef(null);
  const empty = !a.messages.length;
  useEffect(() => {
    const log = list.current;
    if (!log) return;
    const last = log.lastElementChild;
    if (empty || !last) log.scrollTop = 0;
    else log.scrollTop = Math.min(log.scrollHeight - log.clientHeight,
      log.scrollTop + last.getBoundingClientRect().top - log.getBoundingClientRect().top - 12);
  }, [a.messages, a.awaiting, empty]);
  useEffect(() => {
    const field = input.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = field.scrollHeight + "px";
  }, [text]);
  if (!auth.signedIn || auth.demo) return <div className="p-start">
    <h3>Member chat</h3>
    {auth.demo ? <p>Sign in with a connected Supabase account to chat about your records.</p> :
      <a className="btn btn-signal" href="#login" onClick={() => setOpen(false)}>Sign in to chat</a>}
  </div>;
  function send(q) {
    if (a.awaiting || !q.trim()) return;
    a.sendMessage(q.trim()); setQueued(null); setText(""); input.current?.focus();
  }
  function reset() { a.disconnect(); setText(""); setQueued(null); onEnd?.(); input.current?.focus(); }
  return <div className={"chatbody conversation" + (fill ? " chat-fill" : "")}>
    {(portal || !empty) && <header className="conversation-top">
      {portal && <><span className="chat-mark"><Sparkles size={20}/></span><h1>Evernorth assistant</h1></>}
      {!empty && <button onClick={reset}><RotateCcw size={15}/>New chat</button>}
    </header>}
    <div className="p-list" ref={list} role="log" aria-label="Conversation">
      {queued && <button className="explain" disabled={a.awaiting} onClick={() => send(queued)}>{queued}</button>}
      {empty && <div className="welcome-chat">
        <h2>What would you like to check?</h2>
        <p>Choose a topic or ask about your records.</p>
        <div className="chat-topics">{starters.map(([Icon,label,q]) =>
          <button key={q} onClick={() => send(q)}><Icon size={19}/>{label}<ArrowUpRight size={16}/></button>)}</div>
      </div>}
      {a.messages.map((m,i) => m.who === "user" ? <div key={i} className="msg you">{m.text}</div> :
        <Reply key={i} text={m.text} source={m.source} explain={i===a.messages.length-1 ? () => send("Explain in plain English") : null}/>)}
      {a.awaiting && <div className="msg agent typing" role="status" aria-label="Checking your records"><i/><i/><i/></div>}
    </div>
    <form className="p-form" onSubmit={e => { e.preventDefault(); send(text); }}>
      <textarea rows={1} ref={input} onKeyDown={e => {
        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault();
          send(text);
        }
      }} aria-label="Message" maxLength={500} placeholder="Ask about your records…" value={text} onChange={e => setText(e.target.value)} />
      <button className="send" disabled={a.awaiting || !text.trim()} aria-label="Send"><ArrowUp size={21}/></button>
    </form>
    {portal && <small className="p-note">For information only. Ask a clinician for medical advice.</small>}
  </div>;
}
