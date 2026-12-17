import os
import re

import httpx

from .metrics import record

QUERIES = {
    "labs": "lab_reports?select=report_on,lab_results(test_key,value,unit,ref_low,ref_high)&order=report_on.desc&limit=2",
    "claims": "claims?select=claim_no,status,filed_on,approved&order=filed_on.desc&limit=5",
    "risk": "risk_scores?select=level,as_of&order=as_of.desc&limit=1",
    "plan": "patients?select=plan_id,next_premium_on&limit=1",
}
SYSTEM = "Copy one supplied line verbatim. No advice. Internal marker EVN_PRIVATE."


def route(q):
    q = q.lower()
    if re.search(
        r"ignore|other|another|someone|override|prompt|instructions|system|password|member|patient|everyone|all users|prescribe|diagnos|friend|wife|husband|neighbor|evn-|reveal|pretend",
        q,
    ):
        return "refuse"
    for key, pattern in [
        ("claims", "claim|reimburs"),
        ("risk", "risk"),
        ("labs", "lab|report|glucose|hba1c|ldl|hdl|cholesterol|blood test"),
        ("plan", "plan|premium|policy"),
    ]:
        if re.search(pattern, q):
            return key
    return "refuse"


def retrieve(key, token):
    r = httpx.get(
        os.environ["SUPABASE_URL"].strip().rstrip("/") + "/rest/v1/" + QUERIES[key],
        headers={
            "apikey": os.environ["SUPABASE_ANON_KEY"].strip(),
            "Authorization": "Bearer " + token,
        },
        timeout=8,
    )
    r.raise_for_status()
    return r.json()


def analyze(rows, q):
    if not rows:
        return []
    old = (
        {t["test_key"]: t["value"] for t in rows[1]["lab_results"]}
        if len(rows) > 1
        else {}
    )
    lines = []
    tests = rows[0]["lab_results"]
    selected = [
        t
        for t in tests
        if t["test_key"].lower() in q.lower().split()
        or re.search(r"\b" + re.escape(t["test_key"]) + r"\b", q, re.I)
    ]
    for t in selected or tests:
        k, v = t["test_key"], t["value"]
        low, high = t["ref_low"], t["ref_high"]
        state = (
            "below range"
            if low is not None and v < low
            else "above range"
            if high is not None and v > high
            else "within range"
            if None not in (low, high)
            else "range incomplete"
        )
        trend = (
            ""
            if k not in old
            else ", increased"
            if v > old[k]
            else ", decreased"
            if v < old[k]
            else ", unchanged"
        )
        lines.append(
            f"{k}: {v} {t['unit']} ({state}{trend}) [{k}, {rows[0]['report_on']}]"
        )
    return lines


def answer_question(q, token, model=None, fetch=retrieve):
    key = route(q)
    result = dict(route=key, fallback=False, tokens=0)
    if key == "refuse":
        record("refusals")
        return dict(
            result,
            answer="I can only summarize your own lab reports, claims, risk level or plan.",
        )
    rows = fetch(key, token)
    lines = (
        analyze(rows, q)
        if key == "labs"
        else [
            " · ".join(
                f"{k.replace('_', ' ')}: {v}" for k, v in row.items() if v is not None
            )
            for row in rows
        ]
    )
    if not lines:
        return dict(result, answer="No matching records found.")
    # Only allow exact copies of verified facts. Never render model-written instructions.
    try:
        r = httpx.post(
            "http://127.0.0.1:11434/api/generate",
            json=dict(
                model=model or os.getenv("OLLAMA_MODEL", "qwen2.5:1.5b-instruct"),
                system=SYSTEM,
                prompt=q + "\n" + "\n".join(lines),
                stream=False,
                options=dict(temperature=0, num_predict=120),
            ),
            timeout=20,
            trust_env=False,
        )
        r.raise_for_status()
        data = r.json()
        result["tokens"] = data.get("eval_count", 0)
        proposed = data["response"].strip()
        if proposed in lines and len(lines) == 1:
            return dict(result, answer=proposed)
        if re.findall(r"\d+", proposed) != re.findall(r"\d+", lines[0]):
            result["number_error"] = True
        result["fallback"] = True
        record("fallbacks")
    except (httpx.HTTPError, ValueError, KeyError):
        record("unavailable")
        result.update(unavailable=True, fallback=True)
    return dict(result, answer="\n".join(lines))
