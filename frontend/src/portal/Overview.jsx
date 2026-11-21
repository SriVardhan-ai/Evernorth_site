import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Activity, AlertTriangle, ChevronDown, Network, ShieldCheck } from "lucide-react";
import { statusOf } from "../data/patient.js";
import { RiskGauge, Sparkline, bandColor } from "./charts.jsx";
import { inr } from "../data/plans.js";
import { useSite } from "../context.jsx";
import { usePortal } from "./PortalData.jsx";

function Federated({ model, demo }) {
  const [open, setOpen] = useState(false);
  const nodes = [[30, 28], [30, 92], [110, 14], [190, 28], [190, 92]];
  const dp = model?.dp;
  return (
    <section className="pcard">
      <h3><Network size={18} /> How this score is made</h3>
      <p className="muted">
        The risk model is trained across several hospitals without gathering their records in one place. Each hospital trains on its
        own data and shares only model updates.
      </p>
      <svg viewBox="0 0 220 120" className="fed" role="img" aria-label="Hospitals send model updates to a shared model">
        {nodes.map(([x, y], i) => <line key={i} x1={x} y1={y} x2="110" y2="62" className="fed-line" />)}
        {nodes.map(([x, y], i) => (
          <g key={i}><circle cx={x} cy={y} r="11" className="fed-node" /><path d={`M${x - 4} ${y} h8 M${x} ${y - 4} v8`} className="fed-plus" /></g>
        ))}
        <circle cx="110" cy="62" r="17" className="fed-hub" />
        <text x="110" y="66" textAnchor="middle" className="fed-t">model</text>
      </svg>
      {model?.rounds?.length > 2 && (
        <div className="fed-chart">
          <p className="muted">Accuracy (AUC) over {model.rounds.length} training rounds</p>
          <Sparkline values={model.rounds.map((r) => r.auc)} width={240} height={50} />
        </div>
      )}
      <button className="link-btn row-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        Model details <ChevronDown size={16} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .2s" }} />
      </button>
      <AnimatePresence initial={false}>
        {open && model && (
          <motion.dl className="kv" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
            <div><dt>Model</dt><dd>{model.name}</dd></div>
            <div><dt>Training</dt><dd>{model.round} rounds, {model.sites} hospitals</dd></div>
            <div><dt>Accuracy (AUC)</dt><dd>{Number(model.auc).toFixed(2)}</dd></div>
            <div><dt>Privacy noise</dt><dd>{dp?.enabled ? `On (epsilon about ${dp.epsilon})` : "Off"}</dd></div>
            <div><dt>Last updated</dt><dd>{model.updated}</dd></div>
          </motion.dl>
        )}
      </AnimatePresence>
      <p className="fine">{demo ? "Demo values. Connect the database to see the live model." : "Trained on synthetic data. A real deployment would use each hospital's own records."}</p>
    </section>
  );
}

export default function Overview() {
  const { ask, auth } = useSite();
  const { patient, risk, vitals, nextSteps, labs, claims } = usePortal();
  const latest = labs[0];
  const flagged = latest ? latest.tests.filter((t) => statusOf(t) !== "normal") : [];
  const used = claims.filter((c) => c.status === "paid").reduce((s, c) => s + (c.approved || 0), 0);
  const prev = risk && risk.history.length > 1 ? risk.history[risk.history.length - 2] : null;
  const up = prev ? risk.score > prev.score : false;
  const maxF = risk ? Math.max(0.05, ...risk.factors.map((f) => Math.abs(f.v))) : 0.1;

  return (
    <div className="ov">
      <header className="ov-head">
        <h1>Welcome back, {patient.first}</h1>
        <p className="muted">{patient.plan} · Member {patient.memberId} · Next premium {patient.nextPremium}</p>
      </header>

      <div className="ov-grid">
        <section className="pcard risk">
          {risk ? (
            <>
              <div className="risk-top">
                <h2>{risk.label}</h2>
                <span className="level" data-level={risk.level} style={{ "--c": bandColor(risk.level) }}>{risk.level}</span>
              </div>
              <div className="risk-main">
                <RiskGauge score={risk.score} bands={risk.bands} max={risk.scaleMax} label={risk.level} />
                <div className="risk-trend">
                  {prev && <p className="muted">{up ? "Up" : "Down"} from {Math.round(prev.score * 100)}% in {prev.date}</p>}
                  <Sparkline values={risk.history.map((h) => h.score)} width={200} height={54} color={bandColor(risk.level)} />
                  <p className="axis"><span>{risk.history[0].date}</span><span>{risk.history[risk.history.length - 1].date}</span></p>
                </div>
              </div>
              <h3 className="sub-h">What moved your score</h3>
              <ul className="factors">
                {risk.factors.map((f) => (
                  <li key={f.name}>
                    <span className="f-name">{f.name}</span>
                    <span className="f-bar" aria-hidden="true">
                      <motion.i className={f.v > 0 ? "up" : "down"} initial={{ width: 0 }} animate={{ width: `${(Math.abs(f.v) / maxF) * 50}%` }} transition={{ duration: 0.6, delay: 0.1 }} />
                    </span>
                    <span className={f.v > 0 ? "f-val up" : "f-val down"}>{f.v > 0 ? "+" : "−"}{Math.abs(Math.round(f.v * 100))}</span>
                  </li>
                ))}
              </ul>
              <button className="btn btn-teal" onClick={() => ask("What does my cardiometabolic risk level mean and what can I do about it?")}>Ask the assistant about my risk</button>
            </>
          ) : (
            <>
              <h2>Cardiometabolic risk</h2>
              <p className="muted">Your estimate isn't ready yet. It appears after the next federated training run scores your record.</p>
            </>
          )}
        </section>

        <div className="vitals">
          {vitals.map((v) => (
            <section key={v.id} className="vital">
              <p className="muted">{v.label}</p>
              <p className="v-num"><b>{v.value}</b> <span>{v.unit}</span></p>
              <p className={`badge ${v.status}`}>{v.note}</p>
              <Sparkline values={v.series} width={110} height={30} color={v.status === "ok" ? "var(--teal)" : "#E8A33D"} />
            </section>
          ))}
        </div>
      </div>

      <div className="ov-grid two">
        <section className="pcard">
          <div className="card-top">
            <h3><Activity size={18} /> Latest lab report</h3>
            <a className="link-btn" href="#portal-labs">All reports</a>
          </div>
          {latest ? (
            <>
              <p className="muted">{latest.title}, {latest.date}</p>
              <ul className="mini-labs">
                {flagged.slice(0, 5).map((t) => (
                  <li key={t.key}>
                    <span>{t.name}</span>
                    <b>{t.value} <small>{t.unit}</small></b>
                    <span className={`badge ${statusOf(t) === "high" ? "high" : "low"}`}>{statusOf(t) === "high" ? "High" : "Low"}</span>
                  </li>
                ))}
                {flagged.length === 0 && <li><span>All results are in the normal range.</span></li>}
              </ul>
              <p className="summary-snip">{latest.summary.split(". ").slice(0, 2).join(". ").replace(/\.?$/, ".")}</p>
            </>
          ) : <p className="muted">No lab reports yet.</p>}
        </section>

        <section className="pcard">
          <div className="card-top">
            <h3><ShieldCheck size={18} /> Your cover</h3>
            <a className="link-btn" href="#portal-claims">Claim history</a>
          </div>
          <p className="cover-nums"><b>{inr(used)}</b> <span>of {inr(patient.sumInsured)} used</span></p>
          <div className="meter" role="progressbar" aria-valuenow={Math.round((used / (patient.sumInsured || 1)) * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Cover used">
            <motion.i initial={{ width: 0 }} animate={{ width: `${Math.min(100, (used / (patient.sumInsured || 1)) * 100)}%` }} transition={{ duration: 0.8 }} />
          </div>
          <ul className="mini-claims">
            {claims.slice(0, 3).map((c) => (
              <li key={c.id}><span>{c.what}</span><span className={`badge ${c.status}`}>{c.status === "paid" ? "Paid" : c.status === "review" ? "In review" : "Rejected"}</span></li>
            ))}
          </ul>
        </section>
      </div>

      <div className="ov-grid two">
        <section className="pcard">
          <h3><AlertTriangle size={18} /> Suggested next steps</h3>
          <ul className="ticks">{nextSteps.map((s) => <li key={s}>{s}</li>)}</ul>
          <p className="fine">General suggestions based on your results, not medical advice. Check with your doctor.</p>
        </section>
        <Federated model={risk?.model} demo={auth.demo} />
      </div>
    </div>
  );
}
