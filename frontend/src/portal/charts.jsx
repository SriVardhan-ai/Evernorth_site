import { useEffect, useState } from "react";
import { motion } from "framer-motion";

const COLORS = { Low: "var(--teal)", Moderate: "#E8A33D", High: "#D9534F" };
export const bandOf = (bands, score) => (bands.find(([a, b]) => score >= a && score < b) || bands[bands.length - 1])[2];
export const bandColor = (label) => COLORS[label];

export function useCountUp(target, ms = 900) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf, t0;
    const tick = (t) => {
      t0 ??= t;
      const p = Math.min(1, (t - t0) / ms);
      setV(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

const polar = (cx, cy, r, deg) => [cx + r * Math.cos((deg * Math.PI) / 180), cy - r * Math.sin((deg * Math.PI) / 180)];
const arc = (cx, cy, r, a0, a1) => {
  const [x0, y0] = polar(cx, cy, r, 180 - a0 * 180);
  const [x1, y1] = polar(cx, cy, r, 180 - a1 * 180);
  return `M ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1}`;
};

/** Half-circle gauge with an animated needle. score is 0 to 1. */
export function RiskGauge({ score, bands, max = 1, label: given }) {
  const label = given || bandOf(bands, score);
  const f = (x) => Math.min(1, x / max);
  const shown = useCountUp(score * 100);
  return (
    <figure className="gauge" aria-label={`Estimated ${Math.round(score * 100)} percent chance within 12 months, ${label} level`}>
      <svg viewBox="0 0 220 130" role="img" aria-hidden="true">
        <path d={arc(110, 110, 90, 0, 1)} className="gauge-track" />
        {bands.map(([a, b, name]) => (
          <path key={name} d={arc(110, 110, 90, f(a) + 0.004, Math.max(f(a) + 0.01, f(b) - 0.004))} stroke={COLORS[name]} className="gauge-seg" />
        ))}
        <motion.g
          initial={{ rotate: -90 }} animate={{ rotate: f(score) * 180 - 90 }}
          transition={{ type: "spring", stiffness: 60, damping: 14, delay: 0.15 }}
          style={{ transformOrigin: "110px 110px" }}
        >
          <line x1="110" y1="110" x2="110" y2="34" className="needle" />
          <circle cx="110" cy="110" r="8" className="hub" />
        </motion.g>
      </svg>
      <figcaption>
        <b>{Math.round(shown)}%</b><span>chance within 12 months</span>
      </figcaption>
    </figure>
  );
}

export function Sparkline({ values, width = 120, height = 36, color = "var(--teal)" }) {
  const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * (width - 8) + 4, height - 6 - ((v - min) / span) * (height - 12)]);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="spark" aria-hidden="true">
      <motion.path d={d} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, ease: "easeOut" }} />
      <circle cx={lx} cy={ly} r="3.4" fill={color} />
    </svg>
  );
}

/** Where a result sits against its normal range. */
export function RangeBar({ value, range, status }) {
  const { low, high } = range;
  const a = low ?? 0;
  const b = high ?? low * 1.8;
  const dmin = Math.min(a * 0.6, value * 0.9);
  const dmax = Math.max(b * 1.25, value * 1.1);
  const pct = (x) => `${((x - dmin) / (dmax - dmin)) * 100}%`;
  return (
    <span className="rbar" aria-hidden="true">
      <span className="rbar-ok" style={{ left: pct(a), width: `${((b - a) / (dmax - dmin)) * 100}%` }} />
      <motion.span className={`rbar-dot ${status}`} initial={{ left: pct(a) }} animate={{ left: pct(value) }} transition={{ duration: 0.6, ease: "easeOut" }} />
    </span>
  );
}

/** A result across several reports, with its normal range shaded. points: [{label, value}] oldest first. */
export function TrendChart({ points, range, unit }) {
  const W = 520, H = 190, L = 44, R = 16, T = 14, B = 32;
  const vals = points.map((p) => p.value);
  const lo = range.low ?? Math.min(...vals) * 0.9, hi = range.high ?? Math.max(...vals) * 1.1;
  let min = Math.min(lo, ...vals), max = Math.max(hi, ...vals);
  const pad = (max - min) * 0.18 || 1;
  min -= pad; max += pad;
  const x = (i) => L + (i / Math.max(1, points.length - 1)) * (W - L - R);
  const y = (v) => T + (1 - (v - min) / (max - min)) * (H - T - B);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i)} ${y(p.value)}`).join(" ");
  const bandTop = y(range.high ?? max), bandBottom = y(range.low ?? min);
  const fmt = (v) => (Math.abs(v) >= 100 ? Math.round(v) : v.toFixed(1));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="trend" role="img" aria-label={`Trend across ${points.length} reports`}>
      <rect x={L} y={bandTop} width={W - L - R} height={Math.max(2, bandBottom - bandTop)} className="trend-band" />
      {[max, (max + min) / 2, min].map((v, i) => (
        <g key={i}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="trend-grid" /><text x={L - 8} y={y(v) + 4} textAnchor="end" className="trend-t">{fmt(v)}</text></g>
      ))}
      <motion.path key={d} d={d} fill="none" className="trend-line" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8 }} />
      {points.map((p, i) => {
        const out = (range.low != null && p.value < range.low) || (range.high != null && p.value > range.high);
        return (
          <g key={p.label}>
            <circle cx={x(i)} cy={y(p.value)} r="5.5" className={out ? "trend-dot out" : "trend-dot"}><title>{`${p.label}: ${p.value} ${unit}`}</title></circle>
            <text x={x(i)} y={y(p.value) - 11} textAnchor="middle" className="trend-v">{p.value}</text>
            <text x={x(i)} y={H - 8} textAnchor="middle" className="trend-t">{p.label}</text>
          </g>
        );
      })}
    </svg>
  );
}
