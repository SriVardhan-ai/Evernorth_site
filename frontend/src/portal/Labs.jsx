import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { statusOf } from "../data/patient.js";
import { usePortal } from "./PortalData.jsx";
import { RangeBar, TrendChart } from "./charts.jsx";
import { useSite } from "../context.jsx";

const LABEL = { normal: "Normal", high: "High", low: "Low" };

export default function Labs() {
  const { ask } = useSite();
  const { labs: LABS } = usePortal();
  const [id, setId] = useState(LABS[0]?.id);
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [testKey, setTestKey] = useState("hba1c");
  const report = LABS.find((r) => r.id === id) || LABS[0];
  if (!report) return <div className="labs"><h1>Lab reports</h1><p className="muted">No lab reports are on your record yet.</p></div>;
  const tests = report.tests.filter((t) => !onlyFlagged || statusOf(t) !== "normal");

  const trend = useMemo(() => {
    const pts = [...LABS].reverse().map((r) => {
      const t = r.tests.find((x) => x.key === testKey);
      return t ? { label: r.date.slice(3), value: t.value, t } : null;
    }).filter(Boolean);
    return pts;
  }, [testKey]);
  const sel = trend[trend.length - 1]?.t;

  return (
    <div className="labs">
      <h1>Lab reports</h1>
      <div className="labs-grid">
        <ul className="report-list" aria-label="Reports">
          {LABS.map((r) => {
            const flags = r.tests.filter((t) => statusOf(t) !== "normal").length;
            return (
              <li key={r.id}>
                <button className={r.id === id ? "report on" : "report"} onClick={() => setId(r.id)} aria-pressed={r.id === id}>
                  <b>{r.date}</b>
                  <span>{r.title}</span>
                  <small className={flags ? "flag" : "okc"}>{flags ? `${flags} to review` : "All normal"}</small>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="report-detail">
          <AnimatePresence mode="wait">
            <motion.div key={report.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
              <div className="rd-head">
                <div><h2>{report.title}</h2><p className="muted">{report.date} · {report.lab} · Ordered by {report.orderedBy}</p></div>
              </div>

              <section className="summary">
                <h3>Summary in plain language</h3>
                <p>{report.summary}</p>
                <p className="fine">Auto-written summary of sample results. It is not a diagnosis. Talk to your doctor about any result.</p>
                <button className="btn btn-teal" onClick={() => ask(`Explain my ${report.date} lab report ${report.title} in simple words`)}>Ask the assistant to explain</button>
              </section>

              <div className="filters" role="group" aria-label="Filter results">
                <button className={!onlyFlagged ? "pill-btn on" : "pill-btn"} aria-pressed={!onlyFlagged} onClick={() => setOnlyFlagged(false)}>All results</button>
                <button className={onlyFlagged ? "pill-btn on" : "pill-btn"} aria-pressed={onlyFlagged} onClick={() => setOnlyFlagged(true)}>Needs attention</button>
              </div>

              <div className="table-scroll">
                <table className="tests">
                  <thead><tr><th scope="col">Test</th><th scope="col">Result</th><th scope="col">Where it sits</th><th scope="col">Normal range</th><th scope="col">Status</th></tr></thead>
                  <tbody>
                    {tests.length === 0 && <tr><td colSpan={5} className="muted">Everything in this report is in the normal range.</td></tr>}
                    {tests.map((t) => {
                      const s = statusOf(t);
                      return (
                        <tr key={t.key} className={t.key === testKey ? "sel" : ""}>
                          <th scope="row"><button className="link-btn plain" onClick={() => setTestKey(t.key)} aria-label={`Show trend for ${t.name}`}>{t.name}</button></th>
                          <td><b>{t.value}</b> <small>{t.unit}</small></td>
                          <td><RangeBar value={t.value} range={t.ref} status={s} /></td>
                          <td>{t.refText}</td>
                          <td><span className={`badge ${s}`}>{LABEL[s]}</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {sel && trend.length > 1 && (
                <section className="trendbox">
                  <h3>{sel.name} over time</h3>
                  <p className="muted">The shaded band is the normal range. Pick another test above to compare.</p>
                  <TrendChart points={trend} range={sel.ref} unit={sel.unit} />
                </section>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
