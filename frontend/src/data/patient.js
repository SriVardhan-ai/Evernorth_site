// SYNTHETIC DEMO DATA. Every person, hospital and number here is made up.
// Swap this file for API calls later (e.g. /api/patient, /api/risk, /api/labs, /api/claims).

export const PATIENT = {
  name: "Ananya Rao", first: "Ananya", age: 42, sex: "Female",
  memberId: "EVN-SL-48213", plan: "Select 5L", sumInsured: 500000, nextPremium: "11 Dec 2026",
};

export const RISK = {
  label: "Cardiometabolic risk",
  score: 0.41,
  bands: [[0, 0.15, "Low"], [0.15, 0.45, "Moderate"], [0.45, 1, "High"]],
  history: [
    { date: "Nov 2025", score: 0.30 }, { date: "Mar 2026", score: 0.34 },
    { date: "Jul 2026", score: 0.38 }, { date: "Oct 2026", score: 0.41 },
  ],
  // positive pushes the score up, negative lowers it
  factors: [
    { name: "HbA1c 6.1%, rising", v: 0.09 }, { name: "LDL cholesterol 138", v: 0.06 },
    { name: "BMI 27.8", v: 0.05 }, { name: "Family history", v: 0.04 }, { name: "Age 42", v: 0.03 },
    { name: "Non-smoker", v: -0.03 }, { name: "Regular daily steps", v: -0.05 },
  ],
  model: { name: "Federated risk model v0.3", round: "Round 14 of 20", sites: 5, auc: 0.81, updated: "3 Nov 2026" },
};

export const VITALS = [
  { id: "bp", label: "Blood pressure", value: "128/82", unit: "mmHg", status: "watch", note: "Slightly high", series: [122, 124, 126, 125, 127, 128] },
  { id: "hr", label: "Resting heart rate", value: "74", unit: "bpm", status: "ok", note: "Normal", series: [76, 75, 77, 74, 75, 74] },
  { id: "bmi", label: "BMI", value: "27.8", unit: "kg/m²", status: "watch", note: "Overweight range", series: [27.1, 27.3, 27.4, 27.6, 27.7, 27.8] },
  { id: "spo2", label: "Oxygen saturation", value: "98", unit: "%", status: "ok", note: "Normal", series: [98, 97, 98, 98, 99, 98] },
];

export const NEXT_STEPS = [
  "Repeat the HbA1c test around late January 2027.",
  "Discuss LDL cholesterol management with your doctor.",
  "Finish the vitamin D course your doctor prescribed.",
  "Keep up your daily steps. They are your biggest protective factor.",
];

// ref: normal range. null means no limit on that side.
const T = (name, unit, ref, refText) => ({ name, unit, ref, refText });
const TESTS = {
  hba1c: T("HbA1c", "%", { low: null, high: 5.6 }, "Below 5.7"),
  glucose: T("Fasting glucose", "mg/dL", { low: 70, high: 99 }, "70 to 99"),
  chol: T("Total cholesterol", "mg/dL", { low: null, high: 199 }, "Below 200"),
  ldl: T("LDL cholesterol", "mg/dL", { low: null, high: 99 }, "Below 100"),
  hdl: T("HDL cholesterol", "mg/dL", { low: 40, high: null }, "40 or above"),
  tg: T("Triglycerides", "mg/dL", { low: null, high: 149 }, "Below 150"),
  creat: T("Creatinine", "mg/dL", { low: 0.6, high: 1.1 }, "0.6 to 1.1"),
  hb: T("Haemoglobin", "g/dL", { low: 12, high: 15.5 }, "12 to 15.5"),
  vitd: T("Vitamin D", "ng/mL", { low: 30, high: 100 }, "30 to 100"),
};
const row = (key, value) => ({ key, ...TESTS[key], value });

export const LABS = [
  {
    id: "r4", date: "24 Oct 2026", iso: "2026-10-24", lab: "Sunrise Diagnostics", orderedBy: "Dr. Meera Iyer", title: "Diabetes and lipid panel",
    summary: "Your blood sugar markers have moved up for the third report in a row. HbA1c is 6.1%, which is in the pre-diabetes range, and fasting glucose is 104 mg/dL. LDL cholesterol (138 mg/dL) is above the target and vitamin D is low. Kidney function and haemoglobin look normal. Nothing here is an emergency, but it is worth talking to your doctor about lifestyle steps and repeating HbA1c in about three months.",
    tests: [row("hba1c", 6.1), row("glucose", 104), row("chol", 214), row("ldl", 138), row("hdl", 46), row("tg", 148), row("creat", 0.9), row("hb", 12.9), row("vitd", 22)],
  },
  {
    id: "r3", date: "12 Jul 2026", iso: "2026-07-12", lab: "Sunrise Diagnostics", orderedBy: "Dr. Meera Iyer", title: "Diabetes and lipid panel",
    summary: "HbA1c (5.9%) has entered the pre-diabetes range, and LDL cholesterol is above target. Fasting glucose is at the top of the normal range. Other results are normal.",
    tests: [row("hba1c", 5.9), row("glucose", 99), row("chol", 205), row("ldl", 129), row("hdl", 45), row("tg", 152), row("creat", 0.9), row("hb", 12.8)],
  },
  {
    id: "r2", date: "05 Mar 2026", iso: "2026-03-05", lab: "Lakeview Labs", orderedBy: "Dr. Meera Iyer", title: "Routine health panel",
    summary: "Most results are in the normal range. HbA1c (5.8%) is just above the normal limit and LDL cholesterol is slightly high. Worth keeping an eye on at the next check.",
    tests: [row("hba1c", 5.8), row("glucose", 96), row("chol", 198), row("ldl", 122), row("hdl", 47), row("tg", 140), row("creat", 0.8), row("hb", 13.1)],
  },
  {
    id: "r1", date: "20 Nov 2025", iso: "2025-11-20", lab: "Lakeview Labs", orderedBy: "Dr. Meera Iyer", title: "Annual health panel",
    summary: "Blood sugar, kidney function and haemoglobin are all normal. LDL cholesterol is a little above the target.",
    tests: [row("hba1c", 5.6), row("glucose", 94), row("chol", 192), row("ldl", 118), row("hdl", 48), row("tg", 135), row("creat", 0.8), row("hb", 13.0)],
  },
];

export function statusOf(t) {
  const { low, high } = t.ref;
  if (low != null && t.value < low) return "low";
  if (high != null && t.value > high) return "high";
  return "normal";
}

export const CLAIMS = [
  {
    id: "CLM-24455", date: "30 Oct 2026", provider: "Greenleaf Pharmacy", what: "Prescription medicines", claimed: 7200, approved: null, status: "review",
    steps: ["Submitted", "Documents checked", "Under review", "Decision", "Paid"], reached: 3,
  },
  {
    id: "CLM-24310", date: "21 Oct 2026", provider: "Lakeview Eye Centre", what: "Day-care procedure: cataract surgery", claimed: 54000, approved: 48000, status: "paid",
    steps: ["Submitted", "Documents checked", "Under review", "Decision", "Paid"], reached: 5,
    note: "₹6,000 was not covered because it is above the plan's room and procedure limit.",
  },
  {
    id: "CLM-24198", date: "02 Oct 2026", provider: "Sunrise Diagnostics", what: "Annual full body check-up", claimed: 6500, approved: 6500, status: "paid",
    steps: ["Submitted", "Documents checked", "Under review", "Decision", "Paid"], reached: 5,
  },
  {
    id: "CLM-24071", date: "18 Sep 2026", provider: "Sunrise Hospital", what: "Hospital stay (3 days): viral fever with dehydration", claimed: 62400, approved: 58900, status: "paid",
    steps: ["Submitted", "Documents checked", "Under review", "Decision", "Paid"], reached: 5,
    note: "₹3,500 of non-medical items were not covered.",
  },
  {
    id: "CLM-23890", date: "11 Aug 2026", provider: "Greenway Dental", what: "Dental procedure", claimed: 18000, approved: 0, status: "rejected",
    steps: ["Submitted", "Documents checked", "Under review", "Decision"], reached: 4,
    note: "Rejected: routine dental treatment is not covered under this plan unless it follows an accident.",
  },
];

export const PROFILE = {
  details: [
    ["Date of birth", "14 Feb 1984"], ["Sex", "Female"], ["Height", "163 cm"], ["Blood group", "B positive"],
    ["Registered phone", "XXXXXX3210"], ["Last visit", "24 Oct 2026, Dr. Meera Iyer (General Medicine)"],
  ],
  conditions: ["Pre-diabetes, monitoring", "Borderline high cholesterol"],
  allergies: ["Penicillin"],
  medications: ["Vitamin D3, 60,000 IU once a week (8 weeks)"],
  emergency: { name: "Rohit Rao", relation: "Spouse", phone: "XXXXXX4488" },
};

export function demoPortal() {
  return {
    source: "demo",
    patient: { ...PATIENT },
    risk: { ...RISK, level: "Moderate", scaleMax: 0.6, model: { ...RISK.model, sites: RISK.model.sites, updated: RISK.model.updated, dp: { enabled: false }, rounds: Array.from({ length: 14 }, (_, i) => ({ round: i + 1, auc: 0.68 + 0.13 * (1 - Math.exp(-(i + 1) / 4)) })) } },
    vitals: VITALS, nextSteps: NEXT_STEPS, labs: LABS, claims: CLAIMS, profile: PROFILE,
  };
}
