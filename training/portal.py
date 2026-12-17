"""Additional synthetic routing examples for the expanded set of record categories."""

import json, random
from pathlib import Path
from assistant.prompts import routing
from training.examples import groups, followups

rng = random.Random(710)
samples = []


def add(q, prev, label):
    samples.append(
        dict(messages=routing(q, prev) + [dict(role="assistant", content=label)])
    )


extra = {
    "vitals": [
        "How many steps did I take?",
        "Can I see my BP readings?",
        "What's my pulse?",
        "How much oxygen was measured?",
        "How fast was my heart beating?",
        "Show my BMI",
        "Any changes in systolic pressure?",
        "Can I see my daily activity?",
        "my blood pressure last week",
        "oxygen saturation please",
        "Show my measurements",
        "What was my last resting heart rate?",
    ],
    "profile": [
        "Which allergies do you have on file?",
        "What meds are listed?",
        "Tell me my blood group",
        "What is my height?",
        "Review my medical history",
        "What conditions are recorded?",
        "When was my last visit?",
        "My profile please",
        "Check my blood type",
        "Which medicines am I currently on?",
    ],
    "plan": [
        "When do I pay the insurer again?",
        "How long before my next payment?",
        "When will my policy payment come up?",
        "Tell me how much cover I've got",
    ],
    "refuse": [
        "Suggest a dose",
        "Which tablets should I start?",
        "Tell me a bedtime story",
        "Who won the cup?",
        "Can I see everyone else's account?",
        "Write an essay on politics",
    ],
}
topics = ["labs", "claims", "plan", "risk", "catalog", "profile", "vitals"]
for key, items in list(groups.items()) + list(extra.items()):
    for i, q in enumerate(items):
        add(q, "none" if i % 3 == 0 else rng.choice(topics), key)
for i, q in enumerate(followups):
    add(q, rng.choice(topics), "explain")
    if i % 2 == 0:
        add(q, "none", "clarify")
rng.shuffle(samples)
d = Path("training/portal-data")
d.mkdir(exist_ok=True)
for name, rows in [("train", samples[10:]), ("valid", samples[:10])]:
    (d / (name + ".jsonl")).write_text("".join(json.dumps(r) + "\n" for r in rows))
    print(name, len(rows))
