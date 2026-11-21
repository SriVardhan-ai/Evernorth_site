"""The coordinator: averages client updates. It sees parameters only, never member records."""
from __future__ import annotations

import numpy as np

from .client import Update
from .dp import clip


def aggregate(params: np.ndarray, updates: list[Update], *, dp_clip: float | None, dp_sigma: float, rng) -> np.ndarray:
    if dp_sigma > 0 and dp_clip:
        # equal weights so one site's influence is bounded by clip / K; Gaussian noise scaled to that sensitivity
        deltas = [clip(u.delta, dp_clip) for u in updates]
        avg = np.mean(deltas, axis=0)
        avg = avg + rng.normal(0, dp_sigma * dp_clip / len(updates), size=avg.shape)
    else:
        total = sum(u.n for u in updates)
        avg = sum(u.delta * (u.n / total) for u in updates)          # classic FedAvg, weighted by sample count
    return params + avg
