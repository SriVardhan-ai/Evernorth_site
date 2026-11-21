"""Load the synthetic data into Supabase (or any PostgREST).

    python -m data_gen.seed                 # idempotent upsert
    python -m data_gen.seed --reset         # wipe members first
    python -m data_gen.seed --demo-users 6  # also create sign-in accounts for the first members
"""
from __future__ import annotations

import argparse
import os
import sys
from typing import Callable

import httpx

from common.rest import Rest, RestError
from .generate import generate

DEMO_PASSWORD = "Demo@1234"


def supabase_admin_create_user(email: str, password: str) -> str:
    """Create (or find) a confirmed user through the Supabase Auth admin API. Returns the user id."""
    base = os.environ["SUPABASE_URL"].rstrip("/") + "/auth/v1"
    key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    h = {"apikey": key, "Authorization": f"Bearer {key}"}
    r = httpx.post(f"{base}/admin/users", headers=h, json={"email": email, "password": password, "email_confirm": True}, timeout=30)
    if r.status_code in (200, 201):
        return r.json()["id"]
    if r.status_code == 422 or "already" in r.text.lower():
        page = 1
        while True:
            lst = httpx.get(f"{base}/admin/users", headers=h, params={"page": page, "per_page": 200}, timeout=30).json()
            users = lst["users"] if isinstance(lst, dict) else lst
            for u in users:
                if (u.get("email") or "").lower() == email.lower():
                    return u["id"]
            if len(users) < 200:
                break
            page += 1
    raise RestError(f"could not create or find user {email}: {r.status_code} {r.text[:200]}")


def seed(rest: Rest, demo_users: int = 6, reset: bool = False, create_user: Callable[[str, str], str] = supabase_admin_create_user,
         scale: float = 2.5, log=print) -> dict:
    T = generate(scale=scale)
    if reset:
        log("clearing existing members (cascades to vitals, labs, claims, outcomes, risk scores)")
        rest.delete("patients", {"id": "not.is.null"})
    log("reference data")
    rest.insert("sites", T["sites"], upsert_on="id")
    rest.insert("plans", T["plans"], upsert_on="id")
    log(f"{len(T['patients'])} members")
    rest.insert("patients", T["patients"], upsert_on="id")
    for name in ("vitals", "lab_reports", "lab_results", "claims", "outcomes"):
        if name == "vitals" or name == "lab_results":
            # identity-keyed tables have no natural key: replace per run so re-seeding never duplicates
            rest.delete(name, {"patient_id": "not.is.null"})
        log(f"{len(T[name])} {name}")
        rest.insert(name, T[name], upsert_on={"lab_reports": "id", "claims": "id", "outcomes": "patient_id"}.get(name))
    linked = []
    first = T["patients"][:max(0, demo_users)]
    for i, p in enumerate(first):
        email = "ananya.rao@example.com" if i == 0 else f"{p['full_name'].lower().replace(' ', '.')}@example.com"
        uid = create_user(email, DEMO_PASSWORD)
        rest.patch("patients", {"id": p["id"]}, {"auth_user_id": uid})
        linked.append((email, p["member_id"], p["dob"]))
    return {"counts": {k: len(v) for k, v in T.items()}, "demo_logins": linked,
            "unclaimed_samples": [(p["member_id"], p["dob"]) for p in T["patients"][demo_users:demo_users + 5]]}


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--reset", action="store_true")
    ap.add_argument("--demo-users", type=int, default=6)
    ap.add_argument("--scale", type=float, default=2.5, help="2.5 = about 1,500 members; 1.0 = 600")
    a = ap.parse_args()
    out = seed(Rest(), a.demo_users, a.reset, scale=a.scale)
    print("\nDone.", out["counts"])
    print(f"\nDemo sign-ins (password {DEMO_PASSWORD}):")
    for e, m, d in out["demo_logins"]:
        print(f"  {e:38s} member {m}  dob {d}")
    print("\nUnclaimed members for testing Create account (member ID + date of birth):")
    for m, d in out["unclaimed_samples"]:
        print(f"  {m}  {d}")
