"""Reading one site's members through the data API and turning them into feature rows."""
from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from datetime import date

import numpy as np

from common.rest import Rest
from .features import FEATURES

LAB_KEYS = ("hba1c", "glucose", "ldl", "hdl", "tg")


@dataclass
class Row:
    patient_id: str
    as_of: str
    raw: np.ndarray
    latest: bool


def load_site(rest: Rest, site_id: str) -> tuple[list[Row], dict[str, int]]:
    """Feature rows (one per lab report) and 12-month outcomes for the members of one site."""
    filt = {"patients.site_id": f"eq.{site_id}"}
    patients = {p["id"]: p for p in rest.select("patients", "id,dob,sex,smoker,family_history", {"site_id": f"eq.{site_id}"})}
    vit = defaultdict(list)
    for v in rest.select("vitals", "patient_id,measured_on,systolic,bmi,steps_per_day,patients!inner(site_id)", filt):
        vit[v["patient_id"]].append(v)
    labs = defaultdict(lambda: defaultdict(dict))
    for r in rest.select("lab_results", "patient_id,test_key,value,lab_reports!inner(report_on),patients!inner(site_id)", filt):
        if r["test_key"] in LAB_KEYS:
            labs[r["patient_id"]][r["lab_reports"]["report_on"]][r["test_key"]] = float(r["value"])
    y = {o["patient_id"]: int(o["event_12m"]) for o in rest.select("outcomes", "patient_id,event_12m,patients!inner(site_id)", filt)}

    rows: list[Row] = []
    for pid, by_date in labs.items():
        p = patients.get(pid)
        if not p:
            continue
        vs = sorted(vit[pid], key=lambda v: v["measured_on"])
        dates = sorted(by_date)
        for d in dates:
            lab = by_date[d]
            if not all(k in lab for k in LAB_KEYS):
                continue
            v = next((x for x in reversed(vs) if x["measured_on"] <= d), vs[0] if vs else None)
            if v is None:
                continue
            age = (date.fromisoformat(d) - date.fromisoformat(p["dob"])).days / 365.25
            raw = np.array([age, 1.0 if p["sex"] == "Male" else 0.0, float(v["bmi"]), float(v["systolic"]), lab["hba1c"], lab["glucose"], lab["ldl"],
                            lab["hdl"], lab["tg"], 1.0 if p["smoker"] else 0.0, 1.0 if p["family_history"] else 0.0, float(v["steps_per_day"]) / 1000.0])
            rows.append(Row(pid, d, raw, d == dates[-1]))
    assert all(len(r.raw) == len(FEATURES) for r in rows[:1])
    return rows, y
