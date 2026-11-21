import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Mic, MessageSquare, Send } from "lucide-react";
import Orb from "./Orb.jsx";
import { useSite } from "../context.jsx";
import { SUGGESTIONS } from "../data/plans.js";

/** Start screen, transcript, mode switch and input. Used by the floating panel and the portal's Chat tab. */
export default function ChatBody({ chips = SUGGESTIONS, onEnd, fill = false }) {
  const { assistant: a, open, queued, setQueued } = useSite();
  const [text, setText] = useState("");
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const live = a.status === "connected";

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [a.messages, a.awaiting]);

  useEffect(() => {
    if (open && live && a.agentReady) inputRef.current?.focus();
  }, [open, live, a.agentReady]);

  const start = async (voice, question) => {
    const q = question ?? queued;
    setQueued(null);
    await a.connect(voice);
    if (q) a.sendMessage(q);
  };

  const submit = (e) => {
    e.preventDefault();
    if (!text.trim() || !a.agentReady) return;
    a.sendMessage(text);
    setText("");
  };

  const end = () => { a.disconnect(); onEnd?.(); };

  return (
    <div className={fill ? "chatbody fill" : "chatbody"}>
      {a.error && (
        <p className="p-error" role="alert">
          {a.error} <button onClick={a.clearError}>Dismiss</button>
        </p>
      )}

      {a.status === "idle" ? (
        <div className="p-start">
          <Orb state="idle" size={96} />
          <h3>How would you like to ask?</h3>
          {queued && <p className="queued">Your question is ready: “{queued}”</p>}
          <div className="modes">
            <button onClick={() => start(false)}><MessageSquare size={22} /><b>Chat</b><span>Type your questions</span></button>
            <button onClick={() => start(true)}><Mic size={22} /><b>Voice</b><span>Talk out loud</span></button>
          </div>
          {!queued && (
            <ul className="chips">
              {chips.map((q) => (
                <li key={q}><button onClick={() => start(false, q)}>{q}</button></li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <>
          <div className="p-bar">
            <div className="seg" role="group" aria-label="Mode">
              <button className={!a.voiceOn ? "on" : ""} aria-pressed={!a.voiceOn} onClick={() => a.voiceOn && a.toggleVoice()}><MessageSquare size={15} /> Chat</button>
              <button className={a.voiceOn ? "on" : ""} aria-pressed={a.voiceOn} onClick={() => !a.voiceOn && a.toggleVoice()}><Mic size={15} /> Voice</button>
            </div>
            <button className="end" onClick={end}>End</button>
          </div>

          <div className="p-list" ref={listRef} aria-live="polite">
            {a.messages.length === 0 && <p className="p-empty">{a.status === "connecting" ? "Connecting…" : "The assistant will greet you in a moment."}</p>}
            <AnimatePresence initial={false}>
              {a.messages.map((m) => (
                <motion.div key={m.id} className={`msg ${m.who}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}>
                  {m.text}
                </motion.div>
              ))}
              {(a.awaiting || a.agentState === "thinking") && (
                <motion.div key="typing" className="msg agent typing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} aria-label="The assistant is thinking">
                  <i /><i /><i />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {a.agentReady && a.messages.length <= 2 && !a.awaiting && (
            <ul className="chips row">
              {chips.slice(0, 3).map((q) => (
                <li key={q}><button onClick={() => a.sendMessage(q)}>{q}</button></li>
              ))}
            </ul>
          )}

          <form className="p-form" onSubmit={submit}>
            <input
              ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} disabled={!a.agentReady}
              placeholder={a.agentReady ? "Type your question" : "The assistant is joining…"} aria-label="Type a message" autoComplete="off"
            />
            <button type="submit" className="send" disabled={!a.agentReady || !text.trim()} aria-label="Send"><Send size={18} /></button>
          </form>
        </>
      )}
    </div>
  );
}
