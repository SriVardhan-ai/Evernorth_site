import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Maximize2, Minimize2, X } from "lucide-react";
import Orb, { orbStateOf } from "./Orb.jsx";
import ChatBody from "./ChatBody.jsx";
import { useSite } from "../context.jsx";

function statusText(a) {
  if (a.status === "connecting") return "Connecting…";
  if (a.status !== "connected") return "Not connected";
  if (!a.agentReady) return "Assistant is joining…";
  if (a.agentState === "speaking") return "Speaking";
  if (a.agentState === "thinking" || a.awaiting) return "Thinking…";
  return a.voiceOn ? "Listening" : "Ready to chat";
}

export default function AssistantPanel({ hideFab = false }) {
  const { assistant: a, open, setOpen, inlineChat } = useSite();
  const [big, setBig] = useState(false);
  const live = a.status === "connected";
  const orbState = orbStateOf(a);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [setOpen]);

  // The portal's Chat tab shows the conversation inline, so the floating widget steps aside.
  if (inlineChat) return null;

  return (
    <>
      <AnimatePresence>
        {!open && !hideFab && (
          <motion.button
            className={`fab ${live ? "live" : ""}`} onClick={() => setOpen(true)}
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}
            aria-label={live ? "Return to the assistant" : "Talk to us"}
          >
            <span className="fab-orb"><Orb state={live ? orbState : "idle"} level={a.level} size={30} /></span>
            {live ? "Assistant is live" : "Talk to us"}
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && (
          <motion.section
            className={big ? "panel big" : "panel"} role="dialog" aria-label="Evernorth assistant"
            initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
          >
            <header className="panel-top">
              <Orb state={orbState} level={a.level} size={40} />
              <div className="panel-title">
                <b>Evernorth assistant</b>
                <span aria-live="polite">{statusText(a)}</span>
              </div>
              <button className="p-icon" onClick={() => setBig(!big)} aria-label={big ? "Make smaller" : "Make larger"}>
                {big ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
              </button>
              <button className="p-icon" onClick={() => setOpen(false)} aria-label="Minimise assistant"><X size={20} /></button>
            </header>
            <ChatBody onEnd={() => setBig(false)} fill />
            <p className="p-note">Sample data only. Not medical advice.</p>
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}
