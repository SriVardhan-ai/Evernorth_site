"""Resolve the model's references against current records, never model-generated values."""

import re
from collections import defaultdict

NAMES = {
    "glucose": "Blood glucose",
    "ldl": "LDL cholesterol",
    "hdl": "HDL cholesterol",
    "tg": "Triglycerides",
    "hba1c": "HbA1c",
    "vitd": "Vitamin D",
    "chol": "Total cholesterol",
    "hb": "Hemoglobin",
    "creat": "Creatinine",
}
LABELS = {
    "above": "Above the listed range",
    "below": "Below the listed range",
    "within": "Within the listed range",
    "incomplete": "Incomplete reference range",
    "paid": "Paid",
    "review": "Under review",
    "rejected": "Rejected",
}


def groups_for(key, rows, lines, brief=False):
    groups = defaultdict(list)
    if key == "claims":
        for row in rows:
            status = row.get("status")
            if status not in LABELS:
                return {}
            item = row.get("claim_no") or "Claim"
            if not brief and row.get("filed_on"):
                item += " (" + row["filed_on"] + ")"
            if not brief and row.get("approved") is not None:
                item += f", approved amount ₹{row['approved']}"
            groups[status].append(item)
    if key == "labs" and len(lines) > 1:
        for line in lines:
            name, rest = line.split(": ", 1)
            value, status = rest.split(" (", 1)
            group = status.split()[0]
            if group == "range":
                group = "incomplete"
            groups[group].append(
                NAMES.get(name, name) if brief else f"{NAMES.get(name, name)} ({value})"
            )
    return {key: groups[key] for key in LABELS if key in groups}


def resolve(proposed, groups):
    # Each sentence must reference exactly one set. Reject missing, repeated,
    # mismatched or negated categories rather than changing a member's status.
    seen = set()
    output = []
    for line in proposed.strip().splitlines():
        if not line.strip():
            continue
        match = re.fullmatch(r"([^\[\]\d]+?)\s*\[([a-z]+)\][.]?", line.strip())
        if not match:
            return None
        phrase, key = match.groups()
        words = set(re.findall("[a-z]+", phrase.lower()))
        if key not in groups or key in seen or words.intersection(LABELS) != {key}:
            return None
        if words - set(
            "your the these this our report records claims claim lab blood results tests values were was are is still have has an a for on in of range listed reference following under above below within incomplete paid review rejected".split()
        ):
            return None
        seen.add(key)
        output.append(phrase.rstrip(": ") + ": " + ", ".join(groups[key]) + ".")
    if seen != set(groups):
        return None
    return "\n\n".join(output)


def display_groups(groups):
    return "\n\n".join(LABELS[k] + ": " + ", ".join(v) + "." for k, v in groups.items())


def lab_supported(text, line):
    label, rest = line.split(": ", 1)
    measure, state = rest.split(" (", 1)
    current = state.split()[0]
    if current == "range":
        current = "incomplete"
    words = set(re.findall(r"[a-z]+", text.lower()))
    return (
        measure.split()[0] in re.findall(r"\d+(?:\.\d+)?", text)
        and words.intersection({"above", "below", "within", "incomplete"}) == {current}
        and "not" not in words
    )
