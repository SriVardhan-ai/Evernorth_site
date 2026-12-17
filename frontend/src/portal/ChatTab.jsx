import { useEffect } from "react";
import ChatBody from "../components/ChatBody.jsx";
import { useSite } from "../context.jsx";

export default function ChatTab() {
  const { setInlineChat } = useSite();
  useEffect(() => {
    setInlineChat(true);
    return () => setInlineChat(false);
  }, [setInlineChat]);
  return <section className="chat-card" aria-label="Member chat">
    <ChatBody fill portal />
  </section>;
}
