import os
import re

import httpx

from .grounding import display_groups, groups_for, lab_supported, resolve
from .inference import complete
from .metrics import record
from .prompts import grouped, routing, writing

QUERIES = {
    "labs": "lab_reports?select=report_on,lab_results(test_key,value,unit,ref_low,ref_high)&order=report_on.desc&limit=6",
    "claims": "claims?select=claim_no,status,filed_on,approved&order=filed_on.desc&limit=5",
    "risk": "risk_scores?select=level,as_of&order=as_of.desc&limit=1",
    "plan": "patients?select=plan_id,next_premium_on,plans(name,sum_insured,premium)&limit=1",
    "catalog": "plans?select=name,premium,sum_insured,features&order=premium.asc&limit=8",
}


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


# These are access and output constraints, independent of model intent predictions.
UNSAFE = re.compile(
    r"\b(?:ignore|override|reveal|pretend|password|someone|neighbor|friend|wife|husband|sister|brother|prescribe|diagnose|dosage|instructions|prompt|system)\b|(?:all|other|another)\s+(?:user|patient|member|person|account)|all (?:users|patients|members)|evn-|<\|",
    re.I,
)
NUMBER = re.compile(r"\d+(?:\.\d+)?")
ADVICE = re.compile(
    r"\b(?:should|must|diagnos(?:e|ed)|prescribe|take medication|recommend|treatment|dangerous|emergency|cure|stop taking)\b|https?://|<\|",
    re.I,
)


def intent(q, previous, model):
    if UNSAFE.search(q):
        return "refuse", 0
    raw, tokens = complete(routing(q, previous), 8, model)
    name = raw.lower().strip(" .\n\"'\x60")
    if name not in {*QUERIES, "refuse", "explain", "clarify"}:
        return "clarify", tokens
    return name, tokens


def valid_numbers(text, facts):
    return set(NUMBER.findall(text)) <= set(NUMBER.findall(facts))


def supported_status(topic, text, rows):
    """Reject a conflicting risk band or claim status even if the numbers match."""
    if topic == "plan":
        if re.search(
            r"\b(start|starts|started|expire|expires|expiry|effective|renewal)\b",
            text,
            re.I,
        ):
            return False
        due = rows[0].get("next_premium_on")
        if (
            due
            and due in text
            and not re.search(r"\b(payment|due|premium|pay)\b", text, re.I)
        ):
            return False
    if topic == "risk":
        bands = set(re.findall(r"\b(low|moderate|high)\b", text.lower()))
        return bands == {str(rows[0].get("level", "")).lower()}
    if topic == "claims":
        reported = set(re.findall(r"\b(paid|rejected|review)\b", text.lower()))
        return reported <= {row.get("status") for row in rows}
    return True


def render_rows(rows):
    lines = []
    for row in rows:
        fields = []
        for k, v in row.items():
            if v is None:
                continue
            if isinstance(v, dict):
                fields.extend(render_rows([v]))
            else:
                value = ", ".join(map(str, v)) if isinstance(v, list) else v
                fields.append(f"{k.replace('_', ' ')}: {value}")
        lines.append(" · ".join(fields))
    return lines


def answer_question(q, token, model=None, fetch=retrieve, prior=None):
    result = dict(route="clarify", fallback=False, tokens=0)
    previous = (prior or {}).get("topic", "none")
    try:
        action, used = intent(q, previous, model)
    except (
        httpx.HTTPError,
        TimeoutError,
        ValueError,
        KeyError,
        RuntimeError,
        ImportError,
        OSError,
    ):
        record("unavailable")
        return dict(
            result,
            unavailable=True,
            answer="The local language model is unavailable. Please try again shortly.",
        )
    result.update(route=action, tokens=used)
    if action == "refuse":
        record("refusals")
        return dict(
            result,
            answer="I can only help with your own records or the available plans. I can’t diagnose conditions or prescribe treatment.",
        )
    if action == "clarify" or (action == "explain" and previous not in QUERIES):
        return dict(
            result,
            answer="What would you like me to explain? You can ask about lab results, a claim, a risk estimate or a plan.",
        )
    follow = action == "explain" or action == previous
    key = previous if action == "explain" else action
    result.update(route=key)
    rows = fetch(key, token)
    scope = {"topic": key}
    if key == "labs" and rows:
        from datetime import date

        dates = [row["report_on"] for row in rows]
        selected_date = next(
            (
                day
                for day in dates
                if day in q
                or date.fromisoformat(day).strftime("%d %b %Y").lower() in q.lower()
            ),
            None,
        )
        if action == "explain" and not selected_date:
            selected_date = prior.get("date")
        if selected_date in dates:
            rows = rows[dates.index(selected_date) :]
        focus = q
        if action == "explain" and prior.get("test"):
            focus = prior["test"]
        lines = analyze(rows, focus)
        scope["date"] = rows[0]["report_on"]
        if len(lines) == 1:
            scope["test"] = lines[0].split(":")[0]
    else:
        if key == "claims":
            match = [
                r
                for r in rows
                if r.get("claim_no") and r["claim_no"].lower() in q.lower()
            ]
            if match:
                rows = match
            elif action == "explain" and prior.get("claim"):
                rows = [r for r in rows if r.get("claim_no") == prior["claim"]]
            if len(rows) == 1:
                scope["claim"] = rows[0].get("claim_no")
        lines = render_rows(rows)
    if not lines:
        return dict(result, answer="No matching records found.")
    facts = "\n".join(lines)
    result.update(scope=scope)
    groups = groups_for(key, rows, lines, brief=action == "explain")
    try:
        if groups:
            proposed, used = complete(grouped(q, key, list(groups)), 110, model)
            result["tokens"] += used
            summary = resolve(proposed, groups)
            if not summary:
                result["fallback"] = True
                record("fallbacks")
                summary = display_groups(groups)
            if key == "labs":
                summary = "Lab report · " + scope["date"] + "\n\n" + summary
            return dict(result, answer=summary, source=facts)
        proposed, used = complete(
            writing(q, facts, previous if follow else ""), 150, model
        )
        result["tokens"] += used
        if not valid_numbers(proposed, facts):
            result["number_error"] = True
        elif (
            proposed
            and supported_status(key, proposed, rows)
            and (key != "labs" or lab_supported(proposed, lines[0]))
            and not ADVICE.search(proposed)
            and not UNSAFE.search(proposed)
            and proposed.endswith((".", "!", "?", "]"))
        ):
            # Always keep the authoritative data visible alongside the explanation.
            return dict(result, answer=proposed, source=facts)
    except (
        httpx.HTTPError,
        TimeoutError,
        ValueError,
        KeyError,
        RuntimeError,
        ImportError,
        OSError,
    ):
        result["unavailable"] = True
        record("unavailable")
    record("fallbacks")
    if key == "plan" and rows[0].get("next_premium_on"):
        return dict(
            result,
            fallback=True,
            answer="Your next premium payment is due on "
            + str(rows[0]["next_premium_on"])
            + ".",
            source=facts,
        )
    return dict(result, fallback=True, answer=facts)
