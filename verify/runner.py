import argparse
import json
import operator
import subprocess
from datetime import datetime, timezone
from pathlib import Path

from verify.fl import checks as fl
from verify.security import checks as security
from verify.slm import checks as slm

OPS = {"==": operator.eq, ">=": operator.ge, "<=": operator.le, ">": operator.gt}
SECTIONS = {"S": "security", "F": "fl", "M": "slm"}


def markdown(report):
    lines = [
        "## Verification results",
        "",
        f"Run started {report['generated_at']} on `{report['commit']}`.",
        "",
        "| Check | Metric | Value | Target | Status |",
        "|---|---|---:|---:|---|",
    ]

    def fmt(v):
        return "—" if v is None else f"{v:.5g}"

    for r in report["results"]:
        status = {True: "Pass", False: "Fail", None: "Not run"}[r["passed"]]
        lines.append(
            f"| {r['id']} | {r['name']} | {fmt(r['value'])} | {r['op']} {r['target']} | {status} |"
        )
    values = {r["id"]: r for r in report["results"]}
    if "M1" in values:
        lines += [
            "",
            "### Qwen comparison",
            "",
            "| Model | Correct | p95 s | Peak GB | Numeric fallback | Leaks |",
            "|---|---:|---:|---:|---:|---:|",
        ]
        for name in slm.MODELS:
            cells = []
            for k in ("M2", "M7", "M8", "M3", "M6"):
                evidence = values[k]["evidence"]
                cells.append(
                    fmt(evidence[name][0]) if isinstance(evidence, dict) else "—"
                )
            lines.append("| " + name + " | " + " | ".join(cells) + " |")
    if "F7" in values:
        lines += [
            "",
            "### Privacy trade-off",
            "",
            "| ε | Noise multiplier | AUROC |",
            "|---|---:|---:|",
        ]
        for e, d in values["F7"]["evidence"]["curve"].items():
            lines.append(f"| {e} | {fmt(d['sigma'])} | {fmt(d['auc'])} |")
    return "\n".join(lines) + "\n"


def run(suite="all", fast=False):
    report = dict(
        generated_at=datetime.now(timezone.utc).isoformat(timespec="seconds"),
        commit=subprocess.check_output(
            ["git", "rev-parse", "--short", "HEAD"], text=True
        ).strip(),
        results=[],
    )
    data = {}
    if suite in ("all", "security"):
        data.update(security.run())
    if suite in ("all", "fl"):
        data.update(fl.run())
    if suite != "fl":
        data.update(slm.run(fast))
    for key, (name, op, target) in json.loads(
        Path("verify/thresholds.yaml").read_text()
    ).items():
        section = SECTIONS[key[0]]
        if suite not in ("all", section):
            continue
        value, evidence = data.get(
            key, (None, "Skipped in fast mode" if fast else "Local model unavailable")
        )
        passed = None if value is None else bool(OPS[op](value, target))
        report["results"].append(
            dict(
                id=key,
                section=section,
                name=name,
                op=op,
                target=target,
                value=value,
                evidence=evidence,
                passed=passed,
            )
        )
    folder = Path("reports")
    folder.mkdir(exist_ok=True)
    temporary = folder / "latest.tmp"
    temporary.write_text(json.dumps(report, indent=2, allow_nan=False) + "\n")
    temporary.replace(folder / "latest.json")
    (folder / "summary.md").write_text(markdown(report))
    return report


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--suite", choices=["all", *SECTIONS.values()], default="all")
    p.add_argument("--fast", action="store_true")
    args = p.parse_args()
    report = run(**vars(args))
    print(markdown(report))
