import { useEffect, useState } from "react";
import { useSite } from "../context.jsx";

export default function Verification() {
  const { auth } = useSite();
  const [report, setReport] = useState(null);
  const [message, setMessage] = useState("Loading the latest report…");
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const token = await auth.getAccessToken();
        if (!token) throw Error("A signed-in Supabase session is required to view results.");
        const r = await fetch("/api/verify/summary", { headers: { Authorization: "Bearer " + token } });
        if (!r.ok) throw Error(r.status === 404 ? "No report has been generated yet." : "Report unavailable. Please sign in again.");
        const data = await r.json();
        if (active) setReport(data);
      } catch (e) { if (active) setMessage(e.message); }
    }
    load();
    return () => { active = false; };
  }, [auth.getAccessToken]);
  return <section className="verification"><h1>Verification</h1>
    {!report ? <p role="status">{message}</p> : <>
      <p>Synthetic test results · {report.generated_at} · <code>{report.commit}</code></p>
      {Object.entries({security:"Security",fl:"Federated learning",slm:"Assistant"}).map(([key,title]) => {
        const rows = report.results.filter(r => r.section === key);
        return rows.length > 0 && <section key={key}><h2>{title}</h2>
          <div style={{overflowX:"auto"}}><table><thead><tr><th>Check</th><th>Value</th><th>Target</th><th>Status</th></tr></thead>
          <tbody>{rows.map(r => <tr key={r.id}><td><details><summary>{r.id} · {r.name}</summary>
            <pre>{JSON.stringify(r.evidence,null,2)}</pre></details></td>
            <td>{r.value == null ? "—" : Number(r.value.toFixed(4))}</td><td>{r.op} {r.target}</td>
            <td><strong className={String(r.passed)}>{r.passed == null ? "Not run" : r.passed ? "Pass" : "Fail"}</strong></td></tr>)}</tbody></table></div>
        </section>;
      })}
    </>}
  </section>;
}
