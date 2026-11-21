"""Update clipping, Gaussian noise, and a Renyi-DP accountant for the Gaussian mechanism."""
import math

import numpy as np


def clip(delta: np.ndarray, c: float) -> np.ndarray:
    n = float(np.linalg.norm(delta))
    return delta * min(1.0, c / n) if n > 0 else delta


def epsilon(rounds: int, sigma: float, delta: float = 1e-5) -> float | None:
    """Epsilon after `rounds` releases of the aggregate, each with noise multiplier sigma (sensitivity = clip norm).

    This is client-level, central DP with no sub-sampling: RDP(alpha) = alpha / (2 sigma^2) per round.
    With only a handful of sites the guarantee is weak. The number is reported honestly, not as a promise of strong privacy.
    """
    if sigma <= 0 or rounds <= 0:
        return None
    best = float("inf")
    for a in [1 + x / 10 for x in range(1, 200)] + list(range(21, 256)):
        best = min(best, rounds * a / (2 * sigma ** 2) + math.log(1 / delta) / (a - 1))
    return best
