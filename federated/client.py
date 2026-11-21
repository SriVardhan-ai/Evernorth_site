"""One hospital. Its member data never leaves this object: the coordinator only sees model parameters and summary metrics."""
from __future__ import annotations

import zlib
from dataclasses import dataclass

import numpy as np

from .data import Row
from .dp import clip
from .features import FEATURES, describe, level_of, z
from .model import D, auc, local_train, log_loss, predict


@dataclass
class Update:
    delta: np.ndarray
    n: int


class SiteClient:
    def __init__(self, site_id: str, rows: list[Row], y: dict[str, int], val_fraction: float = 0.25):
        self.site_id = site_id
        self._rows = rows
        train_rows = [r for r in rows if r.latest and r.patient_id in y]
        rng = np.random.default_rng(zlib.crc32(site_id.encode()))
        idx = rng.permutation(len(train_rows))
        cut = int(len(idx) * (1 - val_fraction))
        pick = lambda ids: (z(np.array([train_rows[i].raw for i in ids])), np.array([y[train_rows[i].patient_id] for i in ids], dtype=float))
        self._Ztr, self._ytr = pick(idx[:cut])
        self._Zva, self._yva = pick(idx[cut:])
        self.n_train, self.n_val = len(self._ytr), len(self._yva)

    # --- what the coordinator may call -------------------------------------------------
    def fit(self, params: np.ndarray, *, epochs: int, lr: float, batch: int, l2: float, seed: int) -> Update:
        rng = np.random.default_rng(seed + zlib.crc32(self.site_id.encode()))
        new = local_train(np.asarray(params, dtype=float), self._Ztr, self._ytr, epochs, lr, batch, l2, rng)
        return Update(new - params, self.n_train)

    def evaluate(self, params: np.ndarray) -> dict:
        p = predict(np.asarray(params, dtype=float), self._Zva)
        return {"n": self.n_val, "auc": auc(self._yva, p), "loss": log_loss(self._yva, p)}

    def local_only_auc(self, *, rounds: int, epochs: int, lr: float, batch: int, l2: float, seed: int) -> float:
        """Baseline: the same amount of training, but on this site's data alone."""
        w = np.zeros(D + 1)
        rng = np.random.default_rng(seed)
        for _ in range(rounds):
            w = local_train(w, self._Ztr, self._ytr, epochs, lr, batch, l2, rng)
        return self.evaluate(w)["auc"]

    def score(self, params: np.ndarray) -> list[dict]:
        """Risk for each of this site's members, at each of their lab-report dates, with the factors behind the latest one."""
        params = np.asarray(params, dtype=float)
        out = []
        for r in self._rows:
            zz = z(r.raw)
            p = float(predict(params, zz[None, :])[0])
            factors = []
            if r.latest:
                contrib = params[:D] * zz                       # log-odds contribution of each feature vs. the reference person
                dp_ = p * (1 - p) * contrib                     # first-order change in probability
                for i in np.argsort(-np.abs(dp_))[:7]:
                    if abs(dp_[i]) >= 0.002:
                        factors.append({"name": describe(int(i), float(r.raw[i])), "v": round(float(dp_[i]), 4)})
            out.append({"patient_id": r.patient_id, "as_of": r.as_of, "score": round(p, 4), "level": level_of(p), "factors": factors})
        return out
