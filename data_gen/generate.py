"""Synthetic members, vitals, lab reports and claims for the Evernorth demo.

Real patient records cannot be used here: they are protected health information. These records are generated from
distributions close to published adult population statistics, with correlated lab values, ageing trends, and a
clinical-risk outcome that depends on the measured features. Run `python -m data_gen.generate --out data/seed` to dump CSVs.
"""
from __future__ import annotations

import argparse
import csv
import math
import uuid
from datetime import date, timedelta

import numpy as np

from .catalog import *  # noqa: F401,F403

SEED_NAMESPACE = uuid.UUID("5d0b7e0a-3c9f-4f57-9d52-2c8d9f1e0a11")


def _uid(*parts) -> str:
    return str(uuid.uuid5(SEED_NAMESPACE, "/".join(map(str, parts))))


def sigmoid(x):
    return 1 / (1 + np.exp(-x))


# --------------------------------------------------------------------------- lab text
def status_of(key, value):
    _, _, lo, hi, _ = TESTS[key]
    if lo is not None and value < lo:
        return "low"
    if hi is not None and value > hi:
        return "high"
    return "normal"


def summarize(values: dict, prev: dict | None) -> str:
    st = {k: status_of(k, v) for k, v in values.items()}
    out = []
    if "hba1c" in values and st["hba1c"] == "high":
        v = values["hba1c"]
        out.append(f"HbA1c is {v}%, which is in the pre-diabetes range." if v < 6.5 else f"HbA1c is {v}%, which is in the diabetes range.")
        if prev and "hba1c" in prev and v - prev["hba1c"] >= 0.1:
            out[-1] += " It has risen since your last report."
    if st.get("glucose") == "high":
        out.append(f"Fasting glucose is {values['glucose']} mg/dL, above the normal range.")
    if st.get("ldl") == "high":
        out.append(f"LDL cholesterol ({values['ldl']} mg/dL) is above the target.")
    elif st.get("chol") == "high":
        out.append(f"Total cholesterol ({values['chol']} mg/dL) is above the target.")
    if st.get("tg") == "high":
        out.append(f"Triglycerides ({values['tg']} mg/dL) are high.")
    if st.get("hdl") == "low":
        out.append(f"HDL ('good') cholesterol ({values['hdl']} mg/dL) is low.")
    if st.get("vitd") == "low":
        out.append("Vitamin D is low.")
    if st.get("hb") == "low":
        out.append(f"Haemoglobin ({values['hb']} g/dL) is low, which can be a sign of anaemia.")
    if st.get("creat") in ("high", "low"):
        out.append(f"Creatinine ({values['creat']} mg/dL) is outside the normal range, so kidney function should be rechecked.")
    ok = [n for k, n in (("creat", "Kidney function"), ("hb", "haemoglobin")) if st.get(k) == "normal"]
    if not out:
        return "All results in this report are in the normal range."
    if ok:
        txt = " and ".join(ok); out.append(f"{txt[0].upper()}{txt[1:]} look{'s' if len(ok) == 1 else ''} normal.")
    serious = values.get("hba1c", 0) >= 6.5 or values.get("glucose", 0) >= 126 or values.get("creat", 0) > 1.5
    out.append("Please book a visit with your doctor soon." if serious else
               "Nothing here is an emergency, but it is worth talking to your doctor about lifestyle steps and when to repeat the tests.")
    return " ".join(out)


# --------------------------------------------------------------------------- latent model
INTERCEPT = -1.9


def true_logit(age, male, bmi, sbp, hba1c, ldl, hdl, smoker, fam, steps, site_shift):
    """The 'real world' relationship that federated training has to rediscover."""
    return (INTERCEPT + 0.040 * (age - 45) + 0.10 * male + 0.045 * (bmi - 25) + 0.018 * (sbp - 120) + 0.95 * (hba1c - 5.6)
            + 0.011 * (ldl - 110) - 0.012 * (hdl - 50) + 0.65 * smoker + 0.50 * fam - 0.00020 * (steps - 6500) + site_shift)


def _lab_values(rng, age, male, bmi, hba1c, steps, ldl, fam):
    glucose = 18.0 * hba1c - 4.0 + rng.normal(0, 7)
    hdl = 51 - 0.7 * (bmi - 25) + (0 if male else 7) + 0.0006 * (steps - 6500) + rng.normal(0, 7)
    tg = math.exp(4.75 + 0.022 * (bmi - 25) + rng.normal(0, 0.35))
    chol = ldl + hdl + tg / 5
    creat = (0.95 if male else 0.78) + 0.004 * (age - 45) + rng.normal(0, 0.1)
    hb = (14.6 if male else 12.9) + rng.normal(0, 1.0)
    return dict(hba1c=hba1c, glucose=glucose, chol=chol, ldl=ldl, hdl=hdl, tg=tg, creat=creat, hb=hb)


def _round_labs(v):
    r = {}
    for k, x in v.items():
        r[k] = round(float(x), 1) if k in ("hba1c", "creat", "hb") else round(float(x))
        if k == "hba1c":
            r[k] = round(float(np.clip(x, 4.6, 12.0)), 1)
        if k == "creat":
            r[k] = round(float(np.clip(x, 0.4, 3.0)), 2)
        if k == "hb":
            r[k] = round(float(np.clip(x, 7.5, 18)), 1)
        if k in ("glucose", "chol", "ldl", "hdl", "tg", "vitd"):
            r[k] = int(max(15, r[k]))
    return r


# --------------------------------------------------------------------------- one member
def _member_id(rng, code, used):
    while True:
        m = f"EVN-{code}-{int(rng.integers(10000, 99999))}"
        if m not in used:
            used.add(m)
            return m


def _plan_for(age, rng):
    if age >= 60:
        return PLAN_BY_ID["senior"]
    return PLAN_BY_ID[rng.choice(["essential", "select", "premium", "elite"], p=[0.25, 0.35, 0.28, 0.12])]


def _gen_claims(rng, pid, member_no, plan, today, risk_p, forced=None):
    rows = []
    if forced is not None:
        return forced
    n = min(6, rng.poisson(0.9 + 3.0 * risk_p))
    weights = np.array([c[5] for c in CLAIM_TYPES], dtype=float)
    for j in range(n):
        for _ in range(8):
            c = CLAIM_TYPES[rng.choice(len(CLAIM_TYPES), p=weights / weights.sum())]
            if c[4] is None or plan["id"] in c[4]:
                break
        desc, provs, med, spread, _, _ = c
        claimed = int(round(med * math.exp(rng.normal(0, spread)) / 100) * 100)
        filed = today - timedelta(days=int(rng.integers(3, 330)))
        recent = (today - filed).days < 40
        r = rng.random()
        note = None
        if desc.startswith("Dental") and r < 0.85 or (not recent and r < 0.07) or (recent and r < 0.04):
            status, approved, reached = "rejected", 0, 4
            note = REJECT_REASONS[0] if desc.startswith("Dental") else REJECT_REASONS[int(rng.integers(1, len(REJECT_REASONS)))]
        elif recent and r < 0.55:
            status, approved, reached = "review", None, int(rng.choice([2, 3]))
        else:
            status, reached = "paid", 5
            cut = 0 if rng.random() < 0.45 else rng.uniform(0.03, 0.15)
            approved = int(round(claimed * (1 - cut) / 100) * 100)
            if cut:
                note = DEDUCTION_REASONS[int(rng.integers(0, 3))].format(x=f"₹{claimed - approved:,}")
        rows.append(dict(
            id=_uid("claim", pid, j), patient_id=pid, claim_no=f"CLM-{member_no:04d}{j + 1:02d}",
            filed_on=filed.isoformat(), provider=str(rng.choice(provs)), description=desc, claimed=claimed, approved=approved,
            status=status, steps=STEPS[:5] if status != "rejected" else STEPS[:4], reached=reached, note=note))
    rows.sort(key=lambda x: x["filed_on"], reverse=True)
    # never pay out more than the sum insured
    budget = plan["sum_insured"]
    for r in rows[::-1]:
        if r["approved"]:
            r["approved"] = min(r["approved"], budget)
            budget -= r["approved"]
    return rows


def _demo_ananya(site_id, today):
    """A fixed, readable record that matches the earlier prototype screens."""
    pid = _uid("patient", "ananya")
    patient = dict(
        id=pid, auth_user_id=None, site_id=site_id, member_id="EVN-SL-48213", full_name="Ananya Rao", dob="1984-02-14", sex="Female",
        height_cm=163.0, blood_group="B positive", phone_masked="XXXXXX3210", plan_id="select",
        next_premium_on=(today + timedelta(days=33)).isoformat(), smoker=False, family_history=True,
        conditions=["Pre-diabetes, monitoring", "Borderline high cholesterol"], allergies=["Penicillin"],
        medications=["Vitamin D3, 60,000 IU once a week (8 weeks)"], emergency_name="Rohit Rao", emergency_relation="Spouse",
        emergency_phone_masked="XXXXXX4488", last_visit_on=(today - timedelta(days=15)).isoformat(), last_visit_with="Dr. Meera Iyer (General Medicine)")
    series = [  # oldest first: days ago, hba1c, glucose, chol, ldl, hdl, tg, creat, hb, vitd, sbp, hr, bmi, steps
        (353, 5.6, 94, 192, 118, 48, 135, 0.8, 13.0, None, 122, 76, 27.1, 7400),
        (248, 5.8, 96, 198, 122, 47, 140, 0.8, 13.1, None, 124, 75, 27.4, 7300),
        (119, 5.9, 99, 205, 129, 45, 152, 0.9, 12.8, None, 126, 77, 27.6, 7100),
        (15, 6.1, 104, 214, 138, 46, 148, 0.9, 12.9, 22, 128, 74, 27.8, 7200),
    ]
    return patient, series


def generate(seed: int = 42, today: date | None = None, scale: float = 1.0):
    rng = np.random.default_rng(seed)
    today = today or date.today()
    T = {k: [] for k in ["sites", "plans", "patients", "vitals", "lab_reports", "lab_results", "claims", "outcomes"]}
    T["sites"] = [dict(id=i, name=n, city=c) for i, n, c in SITES]
    T["plans"] = [{k: v for k, v in p.items() if k != "code"} for p in PLANS]
    used_ids, member_no = {"EVN-SL-48213"}, 0

    for site_id, prof in SITE_PROFILE.items():
        for k in range(max(10, int(prof["n"] * scale))):
            is_demo = site_id == "hyd-bh" and k == 0
            member_no += 1
            if is_demo:
                patient, series = _demo_ananya(site_id, today)
                pid = patient["id"]
                age, male = 42, 0
                lab_series = [dict(hba1c=s[1], glucose=s[2], chol=s[3], ldl=s[4], hdl=s[5], tg=s[6], creat=s[7], hb=s[8], **({"vitd": s[9]} if s[9] else {})) for s in series]
                vit = [dict(days=s[0], systolic=s[10], diastolic=82 if i == 3 else 80, resting_hr=s[11], spo2=98, bmi=s[12], steps=s[13]) for i, s in enumerate(series)]
                smoker, fam, plan = 0, 1, PLAN_BY_ID["select"]
            else:
                male = int(rng.random() < 0.5)
                age = int(np.clip(rng.normal(*prof["age"]), 21, 80))
                first = rng.choice(FIRST_M if male else FIRST_F)
                name = f"{first} {rng.choice(LAST)}"
                bmi = float(np.clip(rng.normal(*prof["bmi"]) + 0.04 * (age - 45), 17, 42))
                smoker = int(rng.random() < prof["smoker"] * (1.4 if male else 0.5))
                fam = int(rng.random() < 0.27)
                steps = int(np.clip(rng.lognormal(math.log(6400), 0.38), 1500, 17000))
                sbp = float(np.clip(104 + 0.34 * (age - 40) + 0.9 * (bmi - 25) + 0.6 * smoker + rng.normal(0, 9), 90, 190))
                hba1c = float(np.clip(5.1 + 0.014 * (age - 40) + 0.045 * (bmi - 25) + 0.22 * fam + rng.gamma(2.0, 0.12) - 0.2, 4.6, 11))
                ldl = float(np.clip(88 + 0.45 * (age - 40) + 1.3 * (bmi - 25) + 4 * fam + rng.normal(0, 22), 45, 230))
                cur = _lab_values(rng, age, male, bmi, hba1c, steps, ldl, fam)
                n_rep = int(rng.choice([1, 2, 3, 4], p=[0.12, 0.25, 0.33, 0.30]))
                gaps = [int(rng.integers(5, 110))]
                for _ in range(n_rep - 1):
                    gaps.append(gaps[-1] + int(rng.integers(95, 150)))
                d_h, d_l, d_b, d_s = rng.normal(0.05, 0.05), rng.normal(3.5, 4), rng.normal(0.15, 0.25), rng.normal(2, 3)
                lab_series, vit = [], []
                for idx, days in enumerate(sorted(gaps, reverse=True)):      # oldest first
                    back = n_rep - 1 - idx
                    v = dict(cur)
                    v["hba1c"] = cur["hba1c"] - d_h * back + rng.normal(0, 0.04)
                    v["glucose"] = 18.0 * v["hba1c"] - 4.0 + rng.normal(0, 6)
                    v["ldl"] = cur["ldl"] - d_l * back + rng.normal(0, 3)
                    v["chol"] = v["ldl"] + cur["hdl"] + cur["tg"] / 5 + rng.normal(0, 4)
                    v["hdl"] = cur["hdl"] + rng.normal(0, 1.5)
                    v["tg"] = cur["tg"] * math.exp(rng.normal(0, 0.06))
                    lv = _round_labs(v)
                    if back == 0:
                        lv["vitd"] = int(np.clip(rng.normal(27, 9), 8, 60))
                    lab_series.append(lv)
                    vit.append(dict(days=days, systolic=int(sbp - 1.2 * back + rng.normal(0, 2)), diastolic=int(sbp * 0.65 + rng.normal(0, 2)),
                                    resting_hr=int(np.clip(rng.normal(74, 6), 50, 105)), spo2=int(np.clip(rng.normal(97.8, 0.8), 93, 100)),
                                    bmi=round(bmi - d_b * back, 1), steps=int(steps + d_s * 100 * back + rng.normal(0, 150))))
                plan = _plan_for(age, rng)
                pid = _uid("patient", member_no)
                dob = today - timedelta(days=int(age * 365.25 + rng.integers(0, 360)))
                patient = dict(
                    id=pid, auth_user_id=None, site_id=site_id, member_id=_member_id(rng, plan["code"], used_ids),
                    full_name=name, dob=dob.isoformat(), sex="Male" if male else "Female", height_cm=round(float(rng.normal(171 if male else 159, 6)), 1),
                    blood_group=str(rng.choice(BLOOD)), phone_masked=f"XXXXXX{int(rng.integers(1000, 9999))}", plan_id=plan["id"],
                    next_premium_on=(today + timedelta(days=int(rng.integers(5, 330)))).isoformat(), smoker=bool(smoker), family_history=bool(fam),
                    conditions=[], allergies=[str(rng.choice(ALLERGIES))] if rng.random() < 0.18 else [], medications=[],
                    emergency_name=f"{rng.choice(FIRST_F if male else FIRST_M)} {name.split()[1]}", emergency_relation="Spouse" if age > 28 else "Parent",
                    emergency_phone_masked=f"XXXXXX{int(rng.integers(1000, 9999))}",
                    last_visit_on=(today - timedelta(days=min(gaps))).isoformat(), last_visit_with=str(rng.choice(DOCTORS)) + " (General Medicine)")
                latest = lab_series[-1]
                if latest["hba1c"] >= 6.5:
                    patient["conditions"].append("Type 2 diabetes"); patient["medications"].append("Metformin 500 mg twice daily")
                elif latest["hba1c"] >= 5.7:
                    patient["conditions"].append("Pre-diabetes, monitoring")
                if latest["ldl"] >= 130:
                    patient["conditions"].append("High cholesterol" if latest["ldl"] >= 160 else "Borderline high cholesterol")
                    if latest["ldl"] >= 160:
                        patient["medications"].append("Atorvastatin 10 mg once daily")
                if vit[-1]["systolic"] >= 140:
                    patient["conditions"].append("High blood pressure"); patient["medications"].append("Amlodipine 5 mg once daily")
                if latest.get("vitd", 99) < 20:
                    patient["medications"].append("Vitamin D3, 60,000 IU once a week (8 weeks)")

            latest = lab_series[-1]
            lv = vit[-1]
            logit = true_logit(age, male, lv["bmi"], lv["systolic"], latest["hba1c"], latest["ldl"], latest["hdl"], smoker, fam, lv["steps"], prof["risk_shift"])
            p = float(sigmoid(logit))
            T["patients"].append(patient)
            T["outcomes"].append(dict(patient_id=pid, event_12m=bool(rng.random() < p)))

            lab_names = list(rng.choice(LABS, size=2, replace=False))
            doctor = str(rng.choice(DOCTORS))
            prev_vals = None
            for i, (vals, vt) in enumerate(zip(lab_series, vit)):
                on = today - timedelta(days=vt["days"])
                rid = _uid("report", pid, i)
                T["lab_reports"].append(dict(
                    id=rid, patient_id=pid, report_on=on.isoformat(), lab=lab_names[i % 2],
                    ordered_by=doctor, title=PANEL_TITLES[(i + member_no) % 3] if not is_demo else ["Annual health panel", "Routine health panel", "Diabetes and lipid panel", "Diabetes and lipid panel"][i],
                    summary=summarize(vals, prev_vals)))
                for key, value in vals.items():
                    name_, unit, lo, hi, txt = TESTS[key]
                    T["lab_results"].append(dict(report_id=rid, patient_id=pid, test_key=key, name=name_, unit=unit, value=value, ref_low=lo, ref_high=hi, ref_text=txt))
                T["vitals"].append(dict(patient_id=pid, measured_on=on.isoformat(), systolic=vt["systolic"], diastolic=vt["diastolic"],
                                        resting_hr=vt["resting_hr"], spo2=vt["spo2"], bmi=vt["bmi"], steps_per_day=vt["steps"]))
                prev_vals = vals

            forced = None
            if is_demo:
                spec = [("CLM-24455", 4, "Greenleaf Pharmacy", "Prescription medicines", 7200, None, "review", 3, None),
                        ("CLM-24310", 18, "Lakeview Eye Centre", "Day-care procedure: cataract surgery", 54000, 48000, "paid", 5, "₹6,000 was not covered because it is above the plan's room and procedure limit."),
                        ("CLM-24198", 37, "Sunrise Diagnostics", "Annual full body check-up", 6500, 6500, "paid", 5, None),
                        ("CLM-24071", 51, "Sunrise Hospital", "Hospital stay (3 days): viral fever with dehydration", 62400, 58900, "paid", 5, "₹3,500 of non-medical items were not covered."),
                        ("CLM-23890", 88, "Greenway Dental", "Dental procedure", 18000, 0, "rejected", 4, REJECT_REASONS[0])]
                forced = [dict(id=_uid("claim", pid, n), patient_id=pid, claim_no=c, filed_on=(today - timedelta(days=d)).isoformat(), provider=pv, description=ds,
                               claimed=cl, approved=ap, status=stt, steps=STEPS[:5] if stt != "rejected" else STEPS[:4], reached=r, note=nt)
                          for n, (c, d, pv, ds, cl, ap, stt, r, nt) in enumerate(spec)]
            T["claims"].extend(_gen_claims(rng, pid, member_no, plan, today, p, forced))
    return T


def write_csv(T, out):
    import os
    os.makedirs(out, exist_ok=True)
    for name, rows in T.items():
        if not rows:
            continue
        with open(f"{out}/{name}.csv", "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            w.writeheader()
            for r in rows:
                w.writerow({k: ("{" + ",".join('"' + x.replace('"', '') + '"' for x in v) + "}") if isinstance(v, list) else v for k, v in r.items()})


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data/seed")
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--scale", type=float, default=1.0, help="1.0 = about 600 members")
    a = ap.parse_args()
    T = generate(a.seed, scale=a.scale)
    write_csv(T, a.out)
    print({k: len(v) for k, v in T.items()})
