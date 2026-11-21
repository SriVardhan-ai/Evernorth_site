"""A small PostgREST client. Supabase's data API is PostgREST, so the same code talks to Supabase and to a local PostgREST."""
from __future__ import annotations

import os
from typing import Any, Iterable

import httpx

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:  # python-dotenv is optional here
    pass


class RestError(RuntimeError):
    pass


def rest_base() -> str:
    """SUPABASE_REST_URL wins (local testing); otherwise <SUPABASE_URL>/rest/v1."""
    explicit = os.environ.get("SUPABASE_REST_URL")
    if explicit:
        return explicit.rstrip("/")
    url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    if not url:
        raise RestError("SUPABASE_URL is not set. Copy .env.example to .env and fill it in.")
    return url + "/rest/v1"


class Rest:
    def __init__(self, base: str | None = None, key: str | None = None, bearer: str | None = None, timeout: float = 60.0):
        self.base = (base or rest_base()).rstrip("/")
        key = key or os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
        if not key:
            raise RestError("SUPABASE_SERVICE_ROLE_KEY is not set.")
        self.h = {"apikey": key, "Authorization": f"Bearer {bearer or key}"}
        self.c = httpx.Client(timeout=timeout)

    def _check(self, r: httpx.Response):
        if r.status_code >= 400:
            raise RestError(f"{r.request.method} {r.request.url.path} -> {r.status_code}: {r.text[:400]}")
        return r

    def select(self, table: str, select: str = "*", params: dict[str, str] | None = None, order: str | None = None,
               limit: int | None = None, page: int = 1000) -> list[dict]:
        out: list[dict] = []
        start = 0
        while True:
            end = start + page - 1
            if limit is not None:
                end = min(end, limit - 1)
            q = {"select": select, **(params or {})}
            if order:
                q["order"] = order
            r = self._check(self.c.get(f"{self.base}/{table}", params=q, headers={**self.h, "Range-Unit": "items", "Range": f"{start}-{end}"}))
            rows = r.json()
            out.extend(rows)
            if len(rows) < (end - start + 1) or (limit is not None and len(out) >= limit):
                return out
            start = end + 1

    def insert(self, table: str, rows: Iterable[dict], upsert_on: str | None = None, chunk: int = 500) -> int:
        rows = list(rows)
        prefer = "return=minimal" + (",resolution=merge-duplicates" if upsert_on else "")
        params = {"on_conflict": upsert_on} if upsert_on else None
        for i in range(0, len(rows), chunk):
            self._check(self.c.post(f"{self.base}/{table}", params=params, json=rows[i:i + chunk], headers={**self.h, "Prefer": prefer}))
        return len(rows)

    def insert_one(self, table: str, row: dict) -> dict:
        r = self._check(self.c.post(f"{self.base}/{table}", json=row, headers={**self.h, "Prefer": "return=representation"}))
        return r.json()[0]

    def patch(self, table: str, match: dict[str, Any], values: dict) -> None:
        self._check(self.c.patch(f"{self.base}/{table}", params={k: f"eq.{v}" for k, v in match.items()}, json=values,
                                 headers={**self.h, "Prefer": "return=minimal"}))

    def delete(self, table: str, params: dict[str, str]) -> None:
        self._check(self.c.delete(f"{self.base}/{table}", params=params, headers={**self.h, "Prefer": "return=minimal"}))

    def rpc(self, fn: str, args: dict | None = None) -> Any:
        return self._check(self.c.post(f"{self.base}/rpc/{fn}", json=args or {}, headers=self.h)).json()
