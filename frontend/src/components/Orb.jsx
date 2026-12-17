export default function Orb({ state = "idle", level = 0, size = 160 }) {
  const scale = 1 + Math.min(level, 1) * 0.35;
  return (
    <div className={`orb orb-${state}`} style={{ "--s": `${size}px`, "--lvl": scale }} aria-hidden="true">
      <span className="orb-ring r1" />
      <span className="orb-ring r2" />
      <span className="orb-core"><i /><i /><i /></span>
    </div>
  );
}

export function orbStateOf(a) {
  if (a.status !== "connected") return "idle";
  if (a.agentState === "speaking") return "speaking";
  if (a.agentState === "thinking" || a.awaiting) return "thinking";
  return "idle";
}
