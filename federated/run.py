"""One federated cycle: train for R rounds across all sites, publish the model, score members, record the history."""
from __future__ import annotations

import argparse
import time

import numpy as np

from common.rest import Rest
from .client import SiteClient
from .data import load_site
from .dp import epsilon
from .features import FEATURES
from .model import D, auc, local_train, predict
from .server import aggregate


def build_clients(rest: Rest, log=print) -> list[SiteClient]:
    clients = []
    for s in rest.select("sites", "id", order="id"):
        rows, y = load_site(rest, s["id"])
        c = SiteClient(s["id"], rows, y)
        log(f"  site {s['id']}: {c.n_train} train / {c.n_val} validation members")
        clients.append(c)
    return clients


def run_cycle(rest: Rest, rounds: int = 20, *, epochs: int = 2, lr: float = 0.2, batch: int = 32, l2: float = 0.02,
              dp_clip: float = 2.0, dp_sigma: float = 3.0, delta: float = 1e-5, benchmark: bool = False, seed: int = 7,
              warm_start: bool = True, log=print) -> dict:
    t0 = time.time()
    clients = build_clients(rest, log)
    prev = rest.select("fl_models", "version,weights,round,dp", order="version.desc", limit=1)
    params = np.zeros(D + 1)
    version = (prev[0]["version"] + 1) if prev else 1
    done_rounds = 0
    if prev and warm_start:
        full = rest.select("fl_models", "version,weights,bias,round,dp", params={"version": f"eq.{prev[0]['version']}"})[0]
        params = np.array(list(full["weights"]) + [full["bias"]], dtype=float)
        done_rounds = int(full["round"])
    rng = np.random.default_rng(None if dp_sigma else seed)
    history = []
    for r in range(1, rounds + 1):
        updates = [c.fit(params, epochs=epochs, lr=lr, batch=batch, l2=l2, seed=seed * 1000 + done_rounds + r) for c in clients]
        params = aggregate(params, updates, dp_clip=dp_clip, dp_sigma=dp_sigma, rng=rng)
        ev = {c.site_id: c.evaluate(params) for c in clients}
        n = sum(e["n"] for e in ev.values())
        w_auc = sum(e["auc"] * e["n"] for e in ev.values()) / n
        w_loss = sum(e["loss"] * e["n"] for e in ev.values()) / n
        eps = epsilon(done_rounds + r, dp_sigma, delta)
        history.append(dict(model_version=version, round=done_rounds + r, n_sites=len(clients), auc=round(w_auc, 4), loss=round(w_loss, 5),
                            epsilon=round(eps, 2) if eps else None, sites={k: {"n": v["n"], "auc": round(v["auc"], 4)} for k, v in ev.items()}))
        if r == 1 or r % 5 == 0 or r == rounds:
            log(f"  round {done_rounds + r:3d}: AUC {w_auc:.3f}  loss {w_loss:.3f}" + (f"  epsilon {eps:.1f}" if eps else ""))

    final = history[-1]
    local = {c.site_id: round(c.local_only_auc(rounds=done_rounds + rounds, epochs=epochs, lr=lr, batch=batch, l2=l2, seed=seed), 4) for c in clients}
    metrics = {"auc": final["auc"], "loss": final["loss"], "sites": final["sites"], "local_only_auc": local,
               "n_members": sum(c.n_train + c.n_val for c in clients), "trained_in_seconds": round(time.time() - t0, 1)}
    if benchmark:   # deliberately breaks isolation: pools every site's data once, only to show how close FL gets to it
        Ztr = np.vstack([c._Ztr for c in clients]); ytr = np.concatenate([c._ytr for c in clients])
        w = local_train(np.zeros(D + 1), Ztr, ytr, (done_rounds + rounds) * epochs, lr, batch, l2, np.random.default_rng(seed))
        Zva = np.vstack([c._Zva for c in clients]); yva = np.concatenate([c._yva for c in clients])
        metrics["pooled_benchmark_auc"] = round(auc(yva, predict(w, Zva)), 4)
    total_rounds = done_rounds + rounds
    eps = epsilon(total_rounds, dp_sigma, delta)
    dp = {"enabled": dp_sigma > 0, "clip": dp_clip if dp_sigma > 0 else None, "sigma": dp_sigma or None, "delta": delta if dp_sigma > 0 else None,
          "epsilon": round(eps, 2) if eps else None, "rounds": total_rounds}

    rest.insert("fl_models", [{"version": version, "name": f"Federated risk model v{version}", "round": total_rounds, "n_sites": len(clients),
                               "feature_names": FEATURES, "weights": [float(x) for x in params[:D]], "bias": float(params[D]), "metrics": metrics, "dp": dp}])
    rest.insert("fl_rounds", history)

    scored = 0
    for c in clients:                                  # each site scores its own members with the new global model
        rows = [{**s, "model_version": version} for s in c.score(params)]
        rest.insert("risk_scores", rows, upsert_on="patient_id,model_version,as_of")
        scored += len(rows)
    # retention: only the newest model's scores are kept; round history is kept for the latest five models
    rest.delete("risk_scores", {"model_version": f"lt.{version}"})
    rest.delete("fl_rounds", {"model_version": f"lt.{version - 4}"})
    log(f"  model v{version} saved; {scored} risk scores written")
    return {"version": version, "metrics": metrics, "dp": dp, "scored": scored}


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--rounds", type=int, default=20)
    ap.add_argument("--dp-sigma", type=float, default=3.0, help="noise multiplier; 0 turns differential privacy off")
    ap.add_argument("--dp-clip", type=float, default=2.0)
    ap.add_argument("--benchmark", action="store_true")
    ap.add_argument("--cold", action="store_true", help="ignore the previous model and start from zero")
    a = ap.parse_args()
    out = run_cycle(Rest(), a.rounds, dp_sigma=a.dp_sigma, dp_clip=a.dp_clip, benchmark=a.benchmark, warm_start=not a.cold)
    print(out["metrics"])
