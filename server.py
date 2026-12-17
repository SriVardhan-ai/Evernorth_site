from contextlib import asynccontextmanager
import base64
import json
import os
import secrets
import time
from collections import defaultdict, deque
from pathlib import Path
from threading import Lock

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles

from assistant.chat import answer_question
from assistant.context import remember, recall
from assistant.metrics import record, snapshot

load_dotenv()

DIST = Path(__file__).parent / "frontend" / "dist"


@asynccontextmanager
async def lifespan(app):
    url = _env("SUPABASE_URL")
    if url or _env("SUPABASE_ANON_KEY"):
        if (
            not url.startswith("https://")
            or not httpx.URL(url).host
            or not public_key()
        ):
            raise RuntimeError(
                "Configure both an HTTPS Supabase URL and a public anon key."
            )
    yield


_last_cleanup = 0.0
app = FastAPI(
    lifespan=lifespan,
    title="Evernorth Health Services demo",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)
_hits: dict[str, deque] = defaultdict(deque)


def _env(name: str) -> str:
    return os.environ.get(name, "").strip()


def verify_user(access_token: str) -> dict | None:
    """Ask Supabase Auth who this token belongs to. Returns the user (with .id) or None."""
    url, anon = _env("SUPABASE_URL").rstrip("/"), public_key()
    if not url.startswith("https://") or not anon:
        return None
    try:
        r = httpx.get(
            f"{url}/auth/v1/user",
            headers={"apikey": anon, "Authorization": f"Bearer {access_token}"},
            timeout=8,
        )
    except httpx.HTTPError:
        return None
    return r.json() if r.status_code == 200 else None


def _rate_limit(key: str, limit: int = 10, per: int = 60) -> None:
    global _last_cleanup
    now = time.monotonic()
    if now - _last_cleanup >= 60:
        for uid, history in list(_hits.items()):
            if not history or now - history[-1] > per:
                del _hits[uid]
        _last_cleanup = now
    q = _hits[key]
    while q and now - q[0] > per:
        q.popleft()
    if len(q) >= limit:
        record("rate_limits")
        raise HTTPException(429, "Too many requests. Please wait a moment.")
    q.append(now)


@app.get("/api/config")
def config():
    return {
        "supabaseUrl": _env("SUPABASE_URL"),
        "anonKey": public_key(),
        "demoHint": _env("DEMO_HINT") == "1",
    }


lock = Lock()


def public_key():
    key = _env("SUPABASE_ANON_KEY")
    if key.startswith("sb_publishable_"):
        return key
    try:
        if (
            json.loads(base64.urlsafe_b64decode(key.split(".")[1] + "==="))["role"]
            == "anon"
        ):
            return key
    except (ValueError, IndexError, KeyError, TypeError):
        pass
    return ""


@app.middleware("http")
async def secure(request, call_next):
    response = await call_next(request)
    response.headers.update(
        {
            "X-Frame-Options": "DENY",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
            "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self' https://*.supabase.co; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
        }
    )
    if request.url.scheme == "https":
        response.headers["Strict-Transport-Security"] = "max-age=31536000"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


def member(authorization):
    token = (
        authorization[7:].strip()
        if authorization and authorization.lower().startswith("bearer ")
        else ""
    )
    user = verify_user(token) if token else None
    if not user or not user.get("id"):
        record("auth_failures")
        raise HTTPException(401, "Sign in required")
    return user["id"], token


def require_backend_token(x_metrics_token: str | None):
    expected = _env("METRICS_TOKEN")
    if not expected or not secrets.compare_digest(
        expected.encode(), (x_metrics_token or "").encode()
    ):
        raise HTTPException(403)


@app.get("/api/metrics")
def metrics(x_metrics_token: str | None = Header(None)):
    require_backend_token(x_metrics_token)
    return snapshot()


@app.get("/api/verify/summary")
def summary(x_metrics_token: str | None = Header(None)):
    require_backend_token(x_metrics_token)
    path = DIST.parents[1] / "reports/latest.json"
    if not path.exists():
        raise HTTPException(404, "No report yet")
    return json.loads(path.read_text())


@app.post("/api/chat")
async def chat(request: Request, authorization: str | None = Header(None)):
    from starlette.concurrency import run_in_threadpool

    uid, token = await run_in_threadpool(member, authorization)
    with lock:
        _rate_limit(uid)
    raw = bytearray()
    async for chunk in request.stream():
        if len(raw) + len(chunk) > 4096:
            raise HTTPException(413)
        raw.extend(chunk)
    try:
        body = json.loads(raw)
    except (ValueError, RecursionError):
        raise HTTPException(400, "Invalid JSON")
    q = body.get("message") if isinstance(body, dict) else None
    if not isinstance(q, str) or not q.strip() or len(q) > 500:
        raise HTTPException(422, "Enter 1–500 characters")
    handle = body.get("context")
    if handle is not None and (not isinstance(handle, str) or len(handle) > 64):
        raise HTTPException(422, "Invalid context")
    prior = recall(uid, handle) if handle else None
    start = time.monotonic()
    try:
        options = {"prior": prior} if prior else {}
        result = await run_in_threadpool(answer_question, q, token, **options)
        response = {"answer": result["answer"]}
        if result.get("source"):
            response["source"] = result["source"]
        if result.get("scope"):
            response["context"] = remember(uid, result["scope"])
        return response
    except httpx.HTTPError:
        raise HTTPException(503, "Records unavailable")
    finally:
        record("chat", time.monotonic() - start)


if (DIST / "assets").exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")


@app.get("/")
def index():
    page = DIST / "index.html"
    if page.exists():
        return FileResponse(page)
    return HTMLResponse(
        "<h1>Frontend not built</h1><p>Run: <code>cd frontend &amp;&amp; npm install &amp;&amp; npm run build</code></p>",
        status_code=503,
    )


@app.get("/{name}")
def root_file(name: str):
    f = DIST / name
    if f.is_file() and f.parent == DIST:
        return FileResponse(f)
    return HTMLResponse("Not found", status_code=404)
