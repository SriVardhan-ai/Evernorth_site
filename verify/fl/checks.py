"""Controlled five-site simulation using the portal's logistic model and coordinator."""

import numpy as np

from federated.dp import epsilon
from federated.model import D, auc, local_train, predict, sigmoid
from federated.server import Update, aggregate

ROUNDS = 10
CLIP = 0.25


def dataset():
    rng = np.random.default_rng(71)
    sites = []
    for i in range(5):
        x = rng.normal(size=(320, D))
        x[:, 0] += (i - 2) * 0.5
        x[:, 1] = np.where(rng.random(len(x)) < 0.25 + i * 0.125, 1.0, -1.0)
        p = sigmoid(x[:, 0] + 0.4 * x[:, 1] + x[:, 2] + 0.8 * x[:, 3] - 0.5)
        y = (rng.random(len(x)) < p).astype(float)
        sites.append((x, y))
    return sites


def multiplier(target):
    lo, hi = 0.01, 100.0
    for _ in range(50):
        mid = (lo + hi) / 2
        if epsilon(ROUNDS, mid) > target:
            lo = mid
        else:
            hi = mid
    return hi


def run():
    sites = dataset()
    train = [(x[:240], y[:240]) for x, y in sites]
    x, y = (np.concatenate([s[j][240:] for s in sites]) for j in (0, 1))

    def fit(w, data, rng, epochs=1):
        return local_train(w, *data, epochs, 0.12, 32, 0.02, rng)

    def baseline(data):
        return auc(
            y, predict(fit(np.zeros(D + 1), data, np.random.default_rng(42), ROUNDS), x)
        )

    local = [baseline(t) for t in train]
    central = baseline(tuple(np.concatenate(z) for z in zip(*train)))

    def simulate(sigma=0, flip=False, robust=False):
        rng = np.random.default_rng(42)
        noise = np.random.default_rng(73)
        w = np.zeros(D + 1)
        history = []
        for _ in range(ROUNDS):
            updates = [
                Update(fit(w, (a, 1 - b if flip and i == 0 else b), rng) - w, len(b))
                for i, (a, b) in enumerate(train)
            ]
            if robust:
                w += np.median([u.delta for u in updates], axis=0)
            else:
                w = aggregate(w, updates, dp_clip=CLIP, dp_sigma=sigma, rng=noise)
            p = predict(w, x)
            history.append(
                dict(auc=auc(y, p), accuracy=float(((p >= 0.5) == y).mean()))
            )
        return history, p

    sigma = multiplier(8)
    history, p = simulate(sigma)
    score = history[-1]["auc"]
    mix = [
        dict(
            age=float(45 + 14 * a[:, 0].mean()),
            male=float((a[:, 1] > 0).mean()),
            positive=float(b.mean()),
        )
        for a, b in sites
    ]
    groups = {
        f"site {i + 1}": auc(y[i * 80 : i * 80 + 80], p[i * 80 : i * 80 + 80])
        for i in range(5)
    }
    for name, m in [
        ("male", x[:, 1] > 0),
        ("female", x[:, 1] < 0),
        ("under 45", x[:, 0] < 0),
        ("45+", x[:, 0] >= 0),
    ]:
        groups[name] = auc(y[m], p[m])
    bins = np.minimum((p * 10).astype(int), 9)
    ece = sum(abs(float((p[bins == i] - y[bins == i]).sum())) for i in range(10)) / len(
        y
    )
    curve = {}
    for target in ["infinity", 8, 4, 1]:
        s = 0 if target == "infinity" else multiplier(target)
        curve[str(target)] = dict(sigma=s, auc=simulate(s)[0][-1]["auc"])
    losses = [
        simulate(robust=r)[0][-1]["auc"] - simulate(flip=True, robust=r)[0][-1]["auc"]
        for r in (False, True)
    ]
    return {
        "F1": (score - 0.5, dict(rounds=history, baseline=0.5, final=score)),
        "F2": (score - float(np.mean(local)), dict(local=local, federated=score)),
        "F3": (float(abs(central - score)), dict(central=central, federated=score)),
        "F4": (max(t["positive"] for t in mix) - min(t["positive"] for t in mix), mix),
        "F5": (max(groups.values()) - min(groups.values()), groups),
        "F6": (ece, dict(brier=float(np.mean((p - y) ** 2)))),
        "F7": (
            len(curve),
            dict(
                curve=curve,
                clip=CLIP,
                delta=1e-5,
                default_epsilon=epsilon(ROUNDS, sigma),
            ),
        ),
        "F8": (
            (D + 1) * 8 * 5 * ROUNDS / 1e6,
            "Float64 uplink MB for 5 sites over 10 rounds",
        ),
        "F9": (
            losses[0] - losses[1],
            dict(mean_loss=losses[0], median_loss=losses[1], noise=False),
        ),
        "F10": (
            abs(score - simulate(sigma)[0][-1]["auc"]),
            "Two runs, fixed synthetic seed",
        ),
    }
