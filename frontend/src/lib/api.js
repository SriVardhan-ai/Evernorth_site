// Turns database rows into the shapes the portal screens use. Row-level security means every query below
// returns only the signed-in member's own rows, even though none of them filters by member.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const parts = (iso) => { const [y, m, d] = iso.slice(0, 10).split("-").map(Number); return { y, m, d }; };
export const fmtDate = (iso) => { const { y, m, d } = parts(iso); return `${String(d).padStart(2, "0")} ${MONTHS[m - 1]} ${y}`; };
export const fmtMonth = (iso) => { const { y, m } = parts(iso); return `${MONTHS[m - 1]} ${y}`; };
const ageOf = (dob) => { const t = new Date(); const { y, m, d } = parts(dob); let a = t.getFullYear() - y; if (t.getMonth() + 1 < m || (t.getMonth() + 1 === m && t.getDate() < d)) a--; return a; };

const ok = async (p) => { const { data, error } = await p; if (error) throw error; return data; };

export function vitalStatus(id, v) {
  if (id === "bp") return v.systolic >= 140 || v.diastolic >= 90 ? ["high", "High"] : v.systolic >= 130 || v.diastolic >= 85 ? ["watch", "Slightly high"] : ["ok", "Normal"];
  if (id === "hr") return v.resting_hr > 100 || v.resting_hr < 50 ? ["watch", "Outside usual range"] : ["ok", "Normal"];
  if (id === "bmi") return v.bmi >= 30 ? ["high", "Obese range"] : v.bmi >= 25 ? ["watch", "Overweight range"] : v.bmi < 18.5 ? ["watch", "Underweight range"] : ["ok", "Healthy range"];
  return v.spo2 < 95 ? ["watch", "Low"] : ["ok", "Normal"];
}

export function buildVitals(rows) {
  if (!rows.length) return [];
  const asc = [...rows].reverse().slice(-6), last = asc[asc.length - 1];
  const tile = (id, label, value, unit, series) => { const [status, note] = vitalStatus(id, last); return { id, label, value, unit, status, note, series }; };
  return [
    tile("bp", "Blood pressure", `${last.systolic}/${last.diastolic}`, "mmHg", asc.map((r) => r.systolic)),
    tile("hr", "Resting heart rate", String(last.resting_hr), "bpm", asc.map((r) => r.resting_hr)),
    tile("bmi", "BMI", String(last.bmi), "kg/m²", asc.map((r) => Number(r.bmi))),
    tile("spo2", "Oxygen saturation", String(last.spo2), "%", asc.map((r) => r.spo2)),
  ];
}

export function buildNextSteps(labs, vitals, medications) {
  const latest = labs[0]?.tests || [];
  const get = (k) => latest.find((t) => t.key === k)?.value;
  const out = [];
  if (get("hba1c") >= 5.7) out.push("Repeat the HbA1c test in about three months, or as your doctor advises.");
  if (get("ldl") >= 130) out.push("Discuss LDL cholesterol management with your doctor.");
  if (get("vitd") < 30 || medications.some((m) => /vitamin d/i.test(m))) out.push("Follow your doctor's advice on vitamin D.");
  const bp = vitals.find((v) => v.id === "bp");
  if (bp && bp.status !== "ok") out.push("Keep a log of your blood pressure and share it at your next visit.");
  out.push("Keep up regular daily activity. It is one of the strongest protective factors.");
  return out.slice(0, 5);
}

export async function loadPortal(sb) {
  const [pat, vit, reps, claims, risks, models, rounds] = await Promise.all([
    ok(sb.from("patients").select("*, plans(name,sum_insured,premium,features)").limit(1)),
    ok(sb.from("vitals").select("*").order("measured_on", { ascending: false }).limit(8)),
    ok(sb.from("lab_reports").select("id,report_on,lab,ordered_by,title,summary,lab_results(test_key,name,unit,value,ref_low,ref_high,ref_text)").order("report_on", { ascending: false }).limit(6)),
    ok(sb.from("claims").select("*").order("filed_on", { ascending: false })),
    ok(sb.from("risk_scores").select("as_of,score,level,factors,model_version").order("as_of", { ascending: false }).limit(10)),
    ok(sb.from("fl_models").select("version,name,round,n_sites,metrics,dp,created_at").order("version", { ascending: false }).limit(1)),
    ok(sb.from("fl_rounds").select("round,auc,model_version").order("round", { ascending: false }).limit(40)),
  ]);
  const p = pat[0];
  if (!p) return { patient: null };
  const plan = p.plans || {};
  const labs = reps.map((r) => ({
    id: r.id, date: fmtDate(r.report_on), iso: r.report_on, lab: r.lab, orderedBy: r.ordered_by, title: r.title, summary: r.summary,
    tests: [...r.lab_results].sort((a, b) => ["hba1c", "glucose", "chol", "ldl", "hdl", "tg", "creat", "hb", "vitd"].indexOf(a.test_key) - ["hba1c", "glucose", "chol", "ldl", "hdl", "tg", "creat", "hb", "vitd"].indexOf(b.test_key))
      .map((t) => ({ key: t.test_key, name: t.name, unit: t.unit, value: Number(t.value), ref: { low: t.ref_low == null ? null : Number(t.ref_low), high: t.ref_high == null ? null : Number(t.ref_high) }, refText: t.ref_text })),
  }));
  const vitals = buildVitals(vit);
  const newest = risks.length ? Math.max(...risks.map((r) => r.model_version)) : null;
  const rs = risks.filter((r) => r.model_version === newest);
  const m = models[0];
  const risk = rs.length ? {
    label: "Cardiometabolic risk", score: Number(rs[0].score), level: rs[0].level, scaleMax: 0.6,
    bands: [[0, 0.15, "Low"], [0.15, 0.45, "Moderate"], [0.45, 1, "High"]],
    history: [...rs].reverse().map((r) => ({ date: fmtMonth(r.as_of), score: Number(r.score) })),
    factors: rs[0].factors || [],
    model: m ? { name: m.name, round: m.round, sites: m.n_sites, auc: m.metrics?.auc, localOnly: m.metrics?.local_only_auc, updated: fmtDate(m.created_at), dp: m.dp, rounds: [...rounds].reverse().map((r) => ({ round: r.round, auc: Number(r.auc) })) } : null,
  } : null;
  const profile = {
    details: [["Date of birth", fmtDate(p.dob)], ["Sex", p.sex], ["Height", p.height_cm ? `${p.height_cm} cm` : "Not recorded"], ["Blood group", p.blood_group || "Not recorded"],
      ["Registered phone", p.phone_masked || "Not recorded"], ["Last visit", p.last_visit_on ? `${fmtDate(p.last_visit_on)}, ${p.last_visit_with}` : "No visits recorded"]],
    conditions: p.conditions, allergies: p.allergies, medications: p.medications,
    emergency: { name: p.emergency_name, relation: p.emergency_relation, phone: p.emergency_phone_masked },
  };
  return {
    source: "supabase",
    patient: { name: p.full_name, first: p.full_name.split(" ")[0], age: ageOf(p.dob), sex: p.sex, memberId: p.member_id, plan: plan.name || "No plan", sumInsured: plan.sum_insured || 0, nextPremium: p.next_premium_on ? fmtDate(p.next_premium_on) : "Not scheduled" },
    risk, vitals, nextSteps: buildNextSteps(labs, vitals, p.medications), labs,
    claims: claims.map((c) => ({ id: c.claim_no, date: fmtDate(c.filed_on), provider: c.provider, what: c.description, claimed: c.claimed, approved: c.approved, status: c.status, steps: c.steps, reached: c.reached, note: c.note })),
    profile,
  };
}
