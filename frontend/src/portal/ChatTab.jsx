import { useEffect } from "react";
import { ShieldCheck } from "lucide-react";
import ChatBody from "../components/ChatBody.jsx";
import Orb, { orbStateOf } from "../components/Orb.jsx";
import { useSite } from "../context.jsx";

const CHIPS = [
  "Summarise my latest lab report",
  "What does my risk level mean?",
  "Why was my dental claim rejected?",
  "How much of my cover is left?",
];

export default function ChatTab() {
  const { assistant: a, setInlineChat, auth } = useSite();
  useEffect(() => {
    setInlineChat(true);
    return () => setInlineChat(false);
  }, [setInlineChat]);

  return (
    <div className="chat-tab">
      <h1>Chat with the assistant</h1>
      <p className="notice"><ShieldCheck size={18} /> {auth.demo ? "Demo mode: this chat is the general assistant and is not connected to the sample record." : "You are signed in, so the assistant can look up your policy, claims, lab results and risk estimate. It can only see your own records."}</p>
      <section className="chat-card">
        <header className="chat-head">
          <Orb state={orbStateOf(a)} level={a.level} size={36} />
          <div><b>Evernorth assistant</b><span>Voice or text</span></div>
        </header>
        <ChatBody chips={CHIPS} fill />
      </section>
    </div>
  );
}
