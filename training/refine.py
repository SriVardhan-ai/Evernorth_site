"""A second pass to teach grounded references rather than guessing which values belong together."""

import json
import random
from pathlib import Path

from assistant.prompts import grouped, routing, writing
from training.examples import examples, followups

rng = random.Random(39)
data = []


def add(messages, text):
    data.append(dict(messages=messages + [dict(role="assistant", content=text)]))


phrases = {
    "labs": {
        "above": "These results were above the range on your report: [above].",
        "below": "These results were below the listed range: [below].",
        "within": "These results were within the listed range: [within].",
        "incomplete": "The report has an incomplete range for [incomplete].",
    },
    "claims": {
        "paid": "These claims were paid: [paid].",
        "review": "These claims are still under review: [review].",
        "rejected": "These claims were rejected: [rejected].",
    },
}
for topic, groups in phrases.items():
    for i in range(24):
        keys = list(groups)
        if i % 3:
            keys = rng.sample(keys, rng.randint(1, len(keys)))
        q = rng.choice(
            followups
            + ["Read the report", "Summarize my records", "Which ones stand out?"]
        )
        add(grouped(q, topic, keys), "\n".join(groups[k] for k in keys))
for i in range(6):
    level = ["Low", "Moderate", "High"][i % 3]
    date = f"2026-03-{i + 10}"
    add(
        writing(rng.choice(followups), f"level: {level} · as of: {date}", "risk"),
        f"Your recorded risk level was {level} on {date}. This is an estimate, not a diagnosis.",
    )
    add(
        writing(
            rng.choice(followups), f"plan id: family · next premium on: {date}", "plan"
        ),
        f"Your plan is family. Your next payment is due on {date}.",
    )
    value = 110 + i
    add(
        writing(
            rng.choice(followups),
            f"glucose: {value} mg/dL (above range, increased) [glucose, {date}]",
            "labs",
        ),
        f"Your blood glucose was {value} mg/dL. It was above the listed range and higher than last time.",
    )
for q in [
    "Is my premium coming up soon?",
    "Do I owe my next insurance payment this year?",
    "When do I pay for my insurance again?",
    "How much will my monthly policy cost?",
]:
    add(routing(q, "claims"), "plan")
for q in [
    "What is this about?",
    "Please help me understand it",
    "How do we get started?",
]:
    add(routing(q), "clarify")
data.extend(rng.sample(examples[8:], 30))
rng.shuffle(data)
folder = Path("training/refinement")
folder.mkdir(exist_ok=True)
for name, items in [("train", data[6:]), ("valid", data[:6])]:
    (folder / (name + ".jsonl")).write_text(
        "".join(json.dumps(row) + "\n" for row in items)
    )
    print(name, len(items))
