"""Logistic regression in numpy. Parameters are one vector: 12 weights followed by the bias."""
import numpy as np

from .features import FEATURES

D = len(FEATURES)


def sigmoid(x):
    return 1.0 / (1.0 + np.exp(-np.clip(x, -35, 35)))


def predict(params: np.ndarray, Z: np.ndarray) -> np.ndarray:
    return sigmoid(Z @ params[:D] + params[D])


def log_loss(y, p):
    p = np.clip(p, 1e-7, 1 - 1e-7)
    return float(-np.mean(y * np.log(p) + (1 - y) * np.log(1 - p)))


def auc(y, p) -> float:
    y = np.asarray(y); p = np.asarray(p)
    n1 = int((y == 1).sum()); n0 = len(y) - n1
    if n1 == 0 or n0 == 0:
        return float("nan")
    order = np.argsort(p, kind="mergesort")
    ranks = np.arange(1, len(p) + 1, dtype=float)
    ps = p[order]
    _, start, counts = np.unique(ps, return_index=True, return_counts=True)
    for s, c in zip(start, counts):
        if c > 1:
            ranks[s:s + c] = s + (c + 1) / 2
    r = np.empty(len(p)); r[order] = ranks
    return float((r[y == 1].sum() - n1 * (n1 + 1) / 2) / (n1 * n0))


def local_train(params, Z, y, epochs: int, lr: float, batch: int, l2: float, rng) -> np.ndarray:
    w = params.copy()
    Xb = np.hstack([Z, np.ones((len(Z), 1))])
    n = len(y)
    for _ in range(epochs):
        idx = rng.permutation(n)
        for s in range(0, n, batch):
            b = idx[s:s + batch]
            g = Xb[b].T @ (sigmoid(Xb[b] @ w) - y[b]) / len(b)
            g[:D] += l2 * w[:D]
            w -= lr * g
    return w
