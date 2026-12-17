import { useRef, useState } from "react";

export function useAssistant(getAccessToken) {
  const [messages, update] = useState([]);
  const [awaiting, wait] = useState(false);
  const request = useRef(null);
  const context = useRef(null);
  const disconnect = () => {
    request.current?.abort();
    request.current = null;
    context.current = null;
    update([]);
    wait(false);
  };
  async function sendMessage(message) {
    if (request.current || !message.trim()) return;
    const controller = new AbortController();
    request.current = controller;
    wait(true);
    update(prev => [...prev, { who: "user", text: message }]);
    let source;
    let text = "Chat unavailable. Please try again.";
    try {
      const token = await getAccessToken();
      if (!token) text = "Chat requires a member session.";
      else if (!controller.signal.aborted) {
        const response = await fetch("/api/chat", {
          method: "POST", signal: controller.signal,
          headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
          body: JSON.stringify({ message, context: context.current }),
        });
        const data = await response.json();
        if (!controller.signal.aborted && response.ok) context.current = data.context ?? null;
        if (response.ok) source = data.source;
        text = response.ok ? data.answer : response.status === 401 ? "Your session expired. Sign in again to continue." : response.status === 429 ? "You’ve sent several messages. Please wait a minute and try again." : data.detail || text;
      }
    } catch { /* keep the connection error above */ }
    finally {
      if (!controller.signal.aborted) {
        update(prev => [...prev, { who: "agent", text, source }]);
        request.current = null;
        wait(false);
      }
    }
  }
  return { status: messages.length ? "connected" : "idle", agentReady: true, messages, awaiting, sendMessage, disconnect };
}
