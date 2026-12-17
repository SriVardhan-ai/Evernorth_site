import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { HeartPulse, Pill, ShieldCheck } from "lucide-react";
import { useSite } from "../context.jsx";

const TABS = [
  {
    id: "pharmacy", label: "Pharmacy", Icon: Pill,
    title: "Medicines that arrive at your door",
    body: "Order repeat medicines for home delivery. Select 5L members get 10% off Evernorth Home Delivery.",
    points: ["Home delivery", "10% off on Select 5L"],
    ask: "Tell me about Evernorth Home Delivery and which plans get a discount",
  },
  {
    id: "care", label: "Care", Icon: HeartPulse,
    title: "Check-ups and care, built into your plan",
    body: "Select 5L includes one full body check-up a year. Premium 10L and above add an OPD benefit, and Senior Care brings doctor-at-home visits and home nursing.",
    points: ["Yearly full body check-up", "OPD benefit on Premium and Elite", "Home nursing on Senior Care"],
    ask: "Which plans include health check-ups and OPD benefits?",
  },
  {
    id: "benefits", label: "Claims and benefits", Icon: ShieldCheck,
    title: "Cashless treatment and a claims desk that answers",
    body: "Get cashless treatment at network hospitals, with day-care procedures and ambulance cover included from Essential 3L. Premium 10L adds a priority claims desk.",
    points: ["Cashless at network hospitals", "Day-care procedures covered", "Priority claims desk on Premium"],
    ask: "How do claims work and what does cashless treatment cover?",
  },
];

export default function Services() {
  const { ask } = useSite();
  const [id, setId] = useState("pharmacy");
  const tab = TABS.find((t) => t.id === id);

  return (
    <section className="section" id="services">
      <div className="wrap services">
        <div>
          <h2>Everything around your health, in one place</h2>
          <div className="tablist" role="tablist" aria-label="Services">
            {TABS.map(({ id: tid, label, Icon }) => (
              <button
                key={tid} role="tab" aria-selected={tid === id} aria-controls="svc-panel"
                className={tid === id ? "tab on" : "tab"} onClick={() => setId(tid)}
              >
                <Icon size={20} /> {label}
              </button>
            ))}
          </div>
        </div>
        <div className="svc-panel" id="svc-panel" role="tabpanel">
          <AnimatePresence mode="wait">
            <motion.div
              key={tab.id}
              initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.22 }}
            >
              <tab.Icon size={38} className="svc-icon" />
              <h3>{tab.title}</h3>
              <p>{tab.body}</p>
              <ul className="ticks">{tab.points.map((p) => <li key={p}>{p}</li>)}</ul>
              <button className="btn btn-teal" onClick={() => ask(tab.id === "benefits" ? "Show my recent claims" : "Show my policy")}>{tab.id === "benefits" ? "Check my claims" : "Check my policy"}</button>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
