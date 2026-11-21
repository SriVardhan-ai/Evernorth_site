import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, ChevronDown, Clock, XCircle } from "lucide-react";
import { usePortal } from "./PortalData.jsx";
import { inr } from "../data/plans.js";
import { useSite } from "../context.jsx";

const FILTERS = [["all", "All"], ["paid", "Paid"], ["review", "In review"], ["rejected", "Rejected"]];
const NAME = { paid: "Paid", review: "In review", rejected: "Rejected" };
const ICON = { paid: CheckCircle2, review: Clock, rejected: XCircle };

export default function Claims() {
  const { ask } = useSite();
  const { claims: CLAIMS } = usePortal();
  const [filter, setFilter] = useState("all");
  const [open, setOpen] = useState(CLAIMS[0]?.id);
  const list = CLAIMS.filter((c) => filter === "all" || c.status === filter);
  const claimed = CLAIMS.reduce((s, c) => s + c.claimed, 0);
  const approved = CLAIMS.reduce((s, c) => s + (c.approved || 0), 0);
  const pending = CLAIMS.filter((c) => c.status === "review").reduce((s, c) => s + c.claimed, 0);

  return (
    <div className="claims">
      <h1>Claim history</h1>
      <dl className="tiles">
        <div><dt>Total claimed</dt><dd>{inr(claimed)}</dd></div>
        <div><dt>Approved</dt><dd>{inr(approved)}</dd></div>
        <div><dt>Waiting for a decision</dt><dd>{inr(pending)}</dd></div>
        <div><dt>Claims filed</dt><dd>{CLAIMS.length}</dd></div>
      </dl>

      <div className="filters" role="group" aria-label="Filter claims">
        {FILTERS.map(([v, t]) => (
          <button key={v} className={filter === v ? "pill-btn on" : "pill-btn"} aria-pressed={filter === v} onClick={() => setFilter(v)}>{t}</button>
        ))}
      </div>

      {CLAIMS.length === 0 && <p className="muted">No claims on your record yet.</p>}
      <ul className="claim-list">
        <AnimatePresence initial={false}>
          {list.map((c) => {
            const on = open === c.id;
            const Icon = ICON[c.status];
            return (
              <motion.li key={c.id} layout className={on ? "claim on" : "claim"} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
                <button className="claim-row" aria-expanded={on} onClick={() => setOpen(on ? null : c.id)}>
                  <Icon size={22} className={`ci ${c.status}`} />
                  <span className="c-main"><b>{c.what}</b><small>{c.provider} · {c.date} · {c.id}</small></span>
                  <span className="c-amt"><b>{inr(c.claimed)}</b><small>{c.approved == null ? "decision pending" : `${inr(c.approved)} approved`}</small></span>
                  <span className={`badge ${c.status}`}>{NAME[c.status]}</span>
                  <ChevronDown size={18} style={{ transform: on ? "rotate(180deg)" : "none", transition: "transform .2s" }} />
                </button>
                <AnimatePresence initial={false}>
                  {on && (
                    <motion.div className="claim-detail" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }}>
                      <ol className="steps-line" aria-label="Claim progress">
                        {c.steps.map((s, i) => {
                          const done = i < c.reached;
                          const bad = c.status === "rejected" && i === c.reached - 1;
                          return <li key={s} className={bad ? "bad" : done ? "done" : ""}><span className="dot" />{s}</li>;
                        })}
                      </ol>
                      {c.note && <p className="c-note">{c.note}</p>}
                      <button className="btn btn-teal" onClick={() => ask(`Tell me about my claim ${c.id} for ${c.what.toLowerCase()}`)}>Ask the assistant about this claim</button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    </div>
  );
}
