"""What the assistant may tell ONE signed-in member about their own record.

Every function takes the member's patient_id and filters on it. The agent binds that id when the call starts (from the verified
LiveKit identity), so the model has no way to ask for anyone else's data. Outputs are short, plain text for the model to paraphrase.
"""
from __future__ import annotations

from datetime import date

from .rest import Rest


def inr(n) -> str:
    n = int(round(float(n)))
    s = str(abs(n))
    if len(s) > 3:
        head, tail, parts = s[:-3], s[-3:], []
        while len(head) > 2:
            parts.insert(0, head[-2:]); head = head[:-2]
        if head:
            parts.insert(0, head)
        s = ",".join(parts + [tail])
    return ("-" if n < 0 else "") + "₹" + s


def d(iso: str) -> str:
    x = date.fromisoformat(iso[:10])
    return f"{x.day} {x:%b %Y}"


def _status(value, lo, hi) -> str:
    if lo is not None and value < lo:
        return "low"
    if hi is not None and value > hi:
        return "high"
    return "normal"


def policy_summary(rest: Rest, pid: str) -> str:
    p = rest.select("patients", "full_name,member_id,next_premium_on,plans(name,sum_insured,premium,features,maternity,opd)", {"id": f"eq.{pid}"})[0]
    plan = p["plans"] or {}
    claims = rest.select("claims", "approved,status,description,filed_on", {"patient_id": f"eq.{pid}"})
    paid = sum(c["approved"] or 0 for c in claims if c["status"] == "paid")
    review = [c for c in claims if c["status"] == "review"]
    bits = [f"Plan {plan.get('name', 'not set')}, member ID {p['member_id']}.",
            f"Sum insured {inr(plan.get('sum_insured', 0))}; claims paid so far {inr(paid)}, so about {inr(max(0, plan.get('sum_insured', 0) - paid))} of cover remains.",
            f"Annual premium {inr(plan.get('premium', 0))}, next payment due {d(p['next_premium_on'])}." if p.get("next_premium_on") else ""]
    if any("check-up" in f for f in plan.get("features", [])):
        used = any(c["description"].lower().startswith("annual full body") and c["status"] == "paid" for c in claims)
        bits.append("The yearly full body check-up has been used." if used else "The yearly full body check-up has not been used yet.")
    if review:
        bits.append(f"{len(review)} claim(s) are in review.")
    bits.append("Plan highlights: " + "; ".join(plan.get("features", [])) + ".")
    return " ".join(b for b in bits if b)


def claims_summary(rest: Rest, pid: str, status: str = "", claim_no: str = "") -> str:
    params = {"patient_id": f"eq.{pid}"}
    if status in ("paid", "rejected", "review"):
        params["status"] = f"eq.{status}"
    if claim_no:
        params["claim_no"] = f"eq.{claim_no.strip().upper()}"
    rows = rest.select("claims", "claim_no,filed_on,provider,description,claimed,approved,status,note,reached,steps", params, order="filed_on.desc", limit=6)
    if not rows:
        return "No matching claims were found on this member's record."
    out = []
    for c in rows:
        line = f"{c['claim_no']}, filed {d(c['filed_on'])}: {c['description']} at {c['provider']}. Claimed {inr(c['claimed'])}"
        if c["status"] == "paid":
            line += f", approved {inr(c['approved'])}, paid."
        elif c["status"] == "rejected":
            line += ", rejected."
        else:
            line += f", still in review (step {c['reached']} of {len(c['steps'])}: {c['steps'][c['reached'] - 1]})."
        if c.get("note"):
            line += " " + c["note"]
        out.append(line)
    return "\n".join(out)


def lab_summary(rest: Rest, pid: str, test: str = "") -> str:
    reps = rest.select("lab_reports", "report_on,title,lab,summary,lab_results(test_key,name,unit,value,ref_low,ref_high,ref_text)",
                       {"patient_id": f"eq.{pid}"}, order="report_on.desc", limit=4)
    if not reps:
        return "There are no lab reports on this member's record."
    if test:
        t = test.strip().lower()
        pts = []
        for r in reversed(reps):
            for x in r["lab_results"]:
                if t in x["name"].lower() or t == x["test_key"]:
                    pts.append((r["report_on"], x))
        if not pts:
            return f"No result named '{test}' was found. Tests on file: " + ", ".join(sorted({x['name'] for x in reps[0]['lab_results']})) + "."
        x = pts[-1][1]
        trend = "; ".join(f"{d(on)}: {v['value']:g} {v['unit']}" for on, v in pts)
        st = _status(x["value"], x["ref_low"], x["ref_high"])
        return f"{x['name']} over time (oldest to newest): {trend}. Latest is {st} (normal range: {x['ref_text']})."
    r = reps[0]
    flagged = []
    for x in r["lab_results"]:
        st = _status(x["value"], x["ref_low"], x["ref_high"])
        if st != "normal":
            flagged.append(f"{x['name']} {x['value']:g} {x['unit']} ({st}; normal {x['ref_text']})")
    return (f"Latest report: {r['title']} on {d(r['report_on'])} from {r['lab']}. Summary: {r['summary']} "
            + ("Results outside the normal range: " + "; ".join(flagged) + "." if flagged else "All results are in the normal range."))


def risk_summary(rest: Rest, pid: str) -> str:
    cur = rest.select("fl_models", "version", order="version.desc", limit=1)
    if not cur:
        return "No risk estimate has been calculated for this member yet."
    rows = rest.select("risk_scores", "as_of,score,level,factors,model_version", {"patient_id": f"eq.{pid}", "model_version": f"eq.{cur[0]['version']}"},
                       order="as_of.desc", limit=4)
    if not rows:
        return "No risk estimate has been calculated for this member yet."
    latest = rows[0]
    model = rest.select("fl_models", "version,round,n_sites,metrics", {"version": f"eq.{latest['model_version']}"})
    hist = "; ".join(f"{round(float(r['score']) * 100)}% on {d(r['as_of'])}" for r in rows[1:])
    factors = ", ".join(f"{f['name']} ({'raises' if f['v'] > 0 else 'lowers'} the estimate)" for f in latest["factors"][:5])
    txt = (f"Estimated chance of a heart or diabetes-related health event in the next 12 months: {round(float(latest['score']) * 100)}% "
           f"({latest['level']} level), as of {d(latest['as_of'])}.")
    if hist:
        txt += f" Earlier estimates: {hist}."
    if factors:
        txt += f" Main factors: {factors}."
    if model:
        txt += (f" The estimate comes from a model trained across {model[0]['n_sites']} hospitals using federated learning, "
                "so no hospital shares its patient records. It is a planning estimate, not a diagnosis.")
    return txt


def health_profile(rest: Rest, pid: str) -> str:
    p = rest.select("patients", "conditions,allergies,medications,last_visit_on,last_visit_with,blood_group", {"id": f"eq.{pid}"})[0]
    j = lambda xs: ", ".join(xs) if xs else "none recorded"
    return (f"Conditions being monitored: {j(p['conditions'])}. Allergies: {j(p['allergies'])}. Current medicines: {j(p['medications'])}. "
            f"Last visit: {d(p['last_visit_on'])} with {p['last_visit_with']}." if p.get("last_visit_on") else
            f"Conditions: {j(p['conditions'])}. Allergies: {j(p['allergies'])}. Medicines: {j(p['medications'])}.")


def open_ticket(rest: Rest, pid: str, reason: str) -> str:
    t = rest.insert_one("support_tickets", {"patient_id": pid, "reason": reason.strip()[:500]})
    return f"Ticket {t['id'][:8].upper()} created. A support specialist will contact the member within one business day."


def member_by_auth_id(rest: Rest, auth_user_id: str) -> dict | None:
    rows = rest.select("patients", "id,full_name,member_id,site_id", {"auth_user_id": f"eq.{auth_user_id}"}, limit=1)
    return rows[0] if rows else None
