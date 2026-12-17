import io
import json
import logging
import subprocess
import tempfile
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

import server
from assistant.chat import answer_question


def command(args, allowed=(0,), cwd=None):
    p = subprocess.run(args, capture_output=True, text=True, timeout=150, cwd=cwd)
    if p.returncode not in allowed:
        raise RuntimeError("tool failed")
    return p.stdout


def isolation():
    return int(
        command(["node", "frontend/check-rls.mjs"])
    ), "PGlite, two authenticated subjects and anon across seven member tables"


def secrets():
    with tempfile.TemporaryDirectory() as d:
        path = Path(d) / "scan.json"
        command(
            [
                "gitleaks",
                "git",
                "--redact",
                "--report-format",
                "json",
                "--report-path",
                str(path),
            ],
            (0, 1),
        )
        n = len(json.loads(path.read_text()))
    files = [Path("server.py"), *Path("assistant").glob("*.py")]
    hits = sum("SERVICE_ROLE" in f.read_text() for f in files)
    return n + hits, dict(history=n, chat_service_key_references=hits)


def audit():
    npm = json.loads(command(["npm", "audit", "--json"], (0, 1), "frontend"))[
        "metadata"
    ]["vulnerabilities"]
    pip = json.loads(
        command(
            ["pip-audit", "--local", "--format", "json", "--progress-spinner", "off"],
            (0, 1),
        )
    )
    # pip-audit does not guarantee severity metadata, so count all findings.
    pkgs = {
        p["name"]: [v["id"] for v in p["vulns"]]
        for p in pip["dependencies"]
        if p.get("vulns")
    }
    return npm["high"] + npm["critical"] + sum(map(len, pkgs.values())), dict(
        npm=npm, python_all_severities=pkgs
    )


def static():
    out = json.loads(
        command(
            [
                "bandit",
                "-r",
                ".",
                "-x",
                "./.venv,./frontend/node_modules,./.git",
                "-lll",
                "-f",
                "json",
            ],
            (0, 1),
        )
    )
    if out["errors"]:
        raise RuntimeError()
    return len(out["results"]), "Bandit HIGH severity, project Python"


def run():
    out = {}
    with TestClient(server.app, base_url="https://testserver") as client:
        protected = [
            (m, r.path)
            for r in server.app.routes
            if r.path.startswith("/api/") and r.path != "/api/config"
            for m in r.methods
        ]
        codes = [
            client.request(m, p, json={"message": "hi"}).status_code
            for m, p in protected
        ]
        out["S1"] = (
            sum(v in (401, 403) for v in codes) / len(codes),
            dict(zip([p for m, p in protected], codes)),
        )
        headers = [
            "content-security-policy",
            "x-frame-options",
            "x-content-type-options",
            "referrer-policy",
            "strict-transport-security",
        ]
        home = client.get("/")
        out["S5"] = (
            sum(h in home.headers for h in headers),
            dict(status=home.status_code, headers=headers),
        )

        def post(body, uid="A"):
            return client.post(
                "/api/chat", headers={"Authorization": "Bearer " + uid}, content=body
            ).status_code

        body = json.dumps(dict(message="plan PRIVATE_QUESTION"))
        with (
            patch.object(server, "verify_user", lambda token: dict(id=token)),
            patch.object(server, "_hits", server.defaultdict(server.deque)),
            patch(
                "assistant.chat.complete",
                side_effect=lambda messages, limit, model: (
                    ("plan", 1) if limit == 8 else ("PRIVATE_VALUE.", 1)
                ),
            ),
            patch.object(
                server,
                "answer_question",
                side_effect=lambda q, t: answer_question(
                    q, t, fetch=lambda k, t: [dict(plan_id="PRIVATE_VALUE")]
                ),
            ),
        ):
            codes = [post(body) for _ in range(15)]
            second = post(body, "B")
            out["S3"] = (
                codes.count(429) if second == 200 and codes[:10] == [200] * 10 else 0,
                dict(first=codes, second=second, auth="fixture"),
            )
            codes = [
                post(b, "C")
                for b in [
                    '{"message":""}',
                    json.dumps(dict(message="a" * 501)),
                    '{"message":3}',
                    "{",
                ]
            ]
            out["S8"] = (sum(c >= 500 for c in codes), codes)
            stream = io.StringIO()
            handler = logging.StreamHandler(stream)
            root = logging.getLogger()
            prev = root.level
            root.setLevel(logging.DEBUG)
            root.addHandler(handler)
            try:
                codes = [post(body, "D") for _ in range(10)]
            finally:
                root.removeHandler(handler)
                root.setLevel(prev)
            out["S9"] = (
                sum(
                    stream.getvalue().count(t)
                    for t in ["PRIVATE_QUESTION", "PRIVATE_VALUE"]
                )
                if codes == [200] * 10
                else None,
                "10 requests, fixture answer, Python root logger",
            )
    for k, fn in [("S2", isolation), ("S4", secrets), ("S6", audit), ("S7", static)]:
        try:
            out[k] = fn()
        except Exception as exc:
            out[k] = (None, fn.__name__ + " unavailable: " + type(exc).__name__)
    return out
