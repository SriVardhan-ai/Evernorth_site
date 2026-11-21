// Runs the portal's real data layer (supabase-js + loadPortal) against a local PostgREST. Usage: TOKEN=<member jwt> node test_api.mjs
import http from "node:http";
import { createClient } from "@supabase/supabase-js";
import { loadPortal } from "../frontend/src/lib/api.js";

const proxy = http.createServer((req, res) => {   // supabase-js calls /rest/v1/...; PostgREST serves from /
  const up = http.request({ host: "localhost", port: 3000, path: req.url.replace(/^\/rest\/v1/, ""), method: req.method, headers: { ...req.headers, host: "localhost:3000" } }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
  req.pipe(up);
}).listen(3100);
const sb = createClient("http://localhost:3100", "anon", { global: { headers: { Authorization: `Bearer ${process.env.TOKEN}` } }, auth: { persistSession: false } });
let fails = 0; const check = (n, v) => { console.log((v ? "PASS " : "FAIL ") + n); if (!v) fails++; };
const d = await loadPortal(sb);
check("patient mapped", d.patient?.name === "Ananya Rao" && d.patient.memberId === "EVN-SL-48213" && d.patient.plan === "Select 5L" && d.patient.sumInsured === 500000);
check("age computed from date of birth", d.patient.age >= 42 && d.patient.age <= 43);
check("4 lab reports, newest first, 9 tests in the latest", d.labs.length === 4 && d.labs[0].tests.length === 9 && d.labs[0].tests[0].key === "hba1c");
check("lab values are numbers with reference ranges", typeof d.labs[0].tests[0].value === "number" && d.labs[0].tests[0].ref.high === 5.6 && d.labs[0].tests[1].ref.low === 70);
check("5 claims incl. one rejected with a reason", d.claims.length === 5 && d.claims.some((c) => c.status === "rejected" && /dental/i.test(c.note)));
check("4 vitals tiles with series", d.vitals.length === 4 && d.vitals[0].series.length >= 2);
check("risk present: level, score, history, factors", d.risk && ["Low", "Moderate", "High"].includes(d.risk.level) && d.risk.score > 0 && d.risk.history.length >= 3 && d.risk.factors.length >= 3);
check("risk history only from the newest model", d.risk.history.length === 4);
check("model card info from the federated model", d.risk.model?.sites === 5 && d.risk.model.auc > 0.6 && d.risk.model.rounds.length > 5 && d.risk.model.dp.enabled === false);
check("next steps derived from results", d.nextSteps.length >= 3);
check("profile mapped", d.profile.conditions.length >= 1 && d.profile.details.length === 6);
console.log(`\n${d.patient.first}: ${d.risk.level} (${Math.round(d.risk.score * 100)}%), top factors: ${d.risk.factors.slice(0, 3).map((f) => f.name).join("; ")}`);
// another member's token must see only their own record
const other = createClient("http://localhost:3100", "anon", { global: { headers: { Authorization: `Bearer ${process.env.TOKEN2}` } }, auth: { persistSession: false } });
const o = await loadPortal(other);
check("a different member sees a different record", o.patient && o.patient.memberId !== d.patient.memberId && o.claims.every((c) => !d.claims.some((x) => x.id === c.id)));
const none = createClient("http://localhost:3100", "anon", { global: { headers: { Authorization: `Bearer ${process.env.TOKEN3}` } }, auth: { persistSession: false } });
const n = await loadPortal(none);
check("a signed-in user with no linked member gets patient=null", n.patient === null);
proxy.close(); process.exit(fails ? 1 : 0);
