import { labRows, simplify } from "../lib/labChat.js";
import { PLANS, inr } from "../data/plans.js";
import { useRef, useState } from "react";

export function useAssistant(getAccessToken) {
  const [messages, update] = useState([]);
  const [awaiting, wait] = useState(false);
  const request = useRef(null);
  const disconnect = () => {
    request.current?.abort();
    request.current = null;
    update([]);
    wait(false);
  };
  async function sendMessage(message) {
    if (request.current || !message.trim()) return;
    const controller = new AbortController();
    request.current = controller;
    wait(true);
    update(prev => [...prev, { who: "user", text: message }]);
    let text = "Chat unavailable. Please try again.";
    try {
      if (/simple english|plain english|simplify|simpler words/i.test(message)) {
        const rows = messages.filter(m => m.who === "agent").reverse().map(m => labRows(m.text)).find(r => r.length);
        if (rows?.length) { text = simplify(rows); return; }
      }
      const plans = PLANS.filter(p => message.includes(p.name));
      if (plans.length && /^(Compare |Tell me about Evernorth |I.m looking for cover)/i.test(message)) {
        text = plans.map(p => p.name + " · " + inr(p.cover) + " cover · " + inr(p.premium) + " per year. " + p.features.join(". ")).join("\n");
        return;
      }
      const token = await getAccessToken();
      if (!token) text = "Chat requires a member session.";
      else {
        const response = await fetch("/api/chat", {
          method: "POST", signal: controller.signal,
          headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
          body: JSON.stringify({ message }),
        });
        const data = await response.json();
        text = response.ok ? data.answer : data.detail || text;
      }
    } catch { /* use the connection error above */ }
    finally {
      if (!controller.signal.aborted) {
        update(prev => [...prev, { who: "agent", text }]);
        request.current = null;
        wait(false);
      }
    }
  }
  return { status: messages.length ? "connected" : "idle", agentReady: true, messages, awaiting, sendMessage, disconnect };
}
