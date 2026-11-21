import { useMemo, useState } from "react";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { Check, Scale } from "lucide-react";
import { MAX_COVER, PLANS, inr } from "../data/plans.js";
import { useSite } from "../context.jsx";

const FILTERS = [["all", "All plans"], ["individual", "Just me"], ["family", "Family"], ["senior", "Seniors"]];
const SORTS = [["recommended", "Recommended"], ["premium", "Lowest premium"], ["cover", "Highest cover"]];

export default function Plans() {
  const { ask } = useSite();
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("recommended");
  const [picked, setPicked] = useState([]);

  const rows = useMemo(() => {
    const list = PLANS.filter((p) => filter === "all" || p.audience.includes(filter));
    if (sort === "premium") return [...list].sort((a, b) => a.premium - b.premium);
    if (sort === "cover") return [...list].sort((a, b) => b.cover - a.cover);
    return list;
  }, [filter, sort]);

  const toggle = (id) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 3 ? [...p.slice(1), id] : [...p, id]));
  const chosen = PLANS.filter((p) => picked.includes(p.id));

  return (
    <section className="section tinted" id="plans">
      <div className="wrap">
        <div className="sec-head">
          <div>
            <h2>Health plans</h2>
            <p className="sub">Premiums are per year. Tick two or three plans to compare them side by side.</p>
          </div>
          <label className="sort">
            Sort by
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              {SORTS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </select>
          </label>
        </div>

        <div className="filters" role="group" aria-label="Filter plans">
          {FILTERS.map(([v, t]) => (
            <button key={v} className={filter === v ? "pill-btn on" : "pill-btn"} aria-pressed={filter === v} onClick={() => setFilter(v)}>{t}</button>
          ))}
        </div>

        <LayoutGroup>
          <ul className="ladder">
            <AnimatePresence initial={false}>
              {rows.map((p) => {
                const on = picked.includes(p.id);
                return (
                  <motion.li
                    key={p.id} layout className={on ? "rung on" : "rung"}
                    initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }}
                    transition={{ type: "spring", stiffness: 420, damping: 36 }}
                  >
                    <div className="rung-name">
                      <label className="check">
                        <input type="checkbox" checked={on} onChange={() => toggle(p.id)} aria-label={`Compare ${p.name}`} />
                        <span className="box">{on && <Check size={14} />}</span>
                      </label>
                      <div>
                        <h3>{p.name}</h3>
                        <p>{p.blurb}</p>
                      </div>
                    </div>
                    <div className="rung-cover">
                      <b>{inr(p.cover)}</b>
                      <span className="track"><motion.span className="fill" initial={{ width: 0 }} animate={{ width: `${(p.cover / MAX_COVER) * 100}%` }} transition={{ duration: 0.6, ease: "easeOut" }} /></span>
                      <small>sum insured</small>
                    </div>
                    <div className="rung-price"><b>{inr(p.premium)}</b><small>per year</small></div>
                    <ul className="rung-feat">{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
                    <button className="btn btn-teal" onClick={() => ask(`Tell me about Evernorth ${p.name}`)}>Ask about this plan</button>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        </LayoutGroup>

        <AnimatePresence>
          {picked.length === 1 && (
            <motion.p className="compare-hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <Scale size={16} /> Pick one more plan to compare.
            </motion.p>
          )}
          {picked.length >= 2 && (
            <motion.div
              className="compare" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.3 }}
            >
              <div className="compare-inner">
                <div className="compare-top">
                  <h3>Side by side</h3>
                  <button className="link-btn" onClick={() => setPicked([])}>Clear</button>
                </div>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr><th scope="col"><span className="sr">Feature</span></th>{chosen.map((p) => <th key={p.id} scope="col">{p.name}</th>)}</tr>
                    </thead>
                    <tbody>
                      <tr><th scope="row">Sum insured</th>{chosen.map((p) => <td key={p.id}>{inr(p.cover)}</td>)}</tr>
                      <tr><th scope="row">Premium per year</th>{chosen.map((p) => <td key={p.id}>{inr(p.premium)}</td>)}</tr>
                      <tr><th scope="row">Maternity</th>{chosen.map((p) => <td key={p.id}>{p.maternity ? inr(p.maternity) : "Not listed"}</td>)}</tr>
                      <tr><th scope="row">OPD benefit</th>{chosen.map((p) => <td key={p.id}>{p.opd ? inr(p.opd) + " a year" : "Not listed"}</td>)}</tr>
                      <tr><th scope="row">Highlights</th>{chosen.map((p) => <td key={p.id}>{p.features.join(". ")}.</td>)}</tr>
                    </tbody>
                  </table>
                </div>
                <button className="btn btn-signal" onClick={() => ask(`Compare ${chosen.map((p) => p.name).join(" and ")} for me`)}>
                  Ask the assistant to compare these
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
