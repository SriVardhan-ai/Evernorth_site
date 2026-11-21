import { usePortal } from "./PortalData.jsx";

export default function Profile() {
  const { patient: PATIENT, profile: PROFILE } = usePortal();
  const initials = PATIENT.name.split(" ").map((s) => s[0]).join("");
  const e = PROFILE.emergency;
  return (
    <div className="profile">
      <h1>Health profile</h1>
      <section className="pcard id-card">
        <span className="avatar big" aria-hidden="true">{initials}</span>
        <div>
          <h2>{PATIENT.name}</h2>
          <p className="muted">{PATIENT.age} years · {PATIENT.sex} · {PATIENT.plan} · {PATIENT.memberId}</p>
        </div>
      </section>
      <div className="ov-grid two">
        <section className="pcard">
          <h3>Details</h3>
          <dl className="kv open">{PROFILE.details.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        </section>
        <section className="pcard">
          <h3>Conditions being monitored</h3>
          <ul className="tags">{PROFILE.conditions.map((c) => <li key={c}>{c}</li>)}</ul>
          <h3 className="sub-h">Allergies</h3>
          <ul className="tags warn">{PROFILE.allergies.map((c) => <li key={c}>{c}</li>)}</ul>
          <h3 className="sub-h">Current medicines</h3>
          <ul className="tags">{PROFILE.medications.map((c) => <li key={c}>{c}</li>)}</ul>
          <h3 className="sub-h">Emergency contact</h3>
          <p>{e.name} ({e.relation}) · {e.phone}</p>
        </section>
      </div>
      <p className="fine">Demo record built from synthetic data. Phone numbers are masked.</p>
    </div>
  );
}
