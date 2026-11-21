"""Serves the website (React build) and the few server-side endpoints it needs.

    GET /api/config   public Supabase URL + anon key, so the prebuilt site needs no rebuild to connect
    GET /api/token    LiveKit token for the assistant. Signed-in members send their Supabase access token; the server
                      checks it with Supabase and signs the LiveKit identity as that user id. Visitors get a "visitor-..." identity.

Run:  uvicorn server:app --reload --port 8000     (the agent runs separately: python -m voice_agent.main dev)
"""
import os
import time
import uuid
from collections import defaultdict, deque
from pathlib import Path

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from livekit import api

load_dotenv()

DIST = Path(__file__).parent / "frontend" / "dist"
app = FastAPI(title="Evernorth Health Services demo")
_hits: dict[str, deque] = defaultdict(deque)


def _env(name: str) -> str:
    return os.environ.get(name, "").strip()


def verify_user(access_token: str) -> dict | None:
    """Ask Supabase Auth who this token belongs to. Returns the user (with .id) or None."""
    url, anon = _env("SUPABASE_URL").rstrip("/"), _env("SUPABASE_ANON_KEY")
    if not url or not anon:
        return None
    try:
        r = httpx.get(f"{url}/auth/v1/user", headers={"apikey": anon, "Authorization": f"Bearer {access_token}"}, timeout=8)
    except httpx.HTTPError:
        return None
    return r.json() if r.status_code == 200 else None


def _rate_limit(key: str, limit: int = 20, per: int = 60) -> None:
    q, now = _hits[key], time.time()
    while q and now - q[0] > per:
        q.popleft()
    if len(q) >= limit:
        raise HTTPException(429, "Too many requests. Please wait a moment.")
    q.append(now)


@app.get("/api/config")
def config():
    return {"supabaseUrl": _env("SUPABASE_URL"), "anonKey": _env("SUPABASE_ANON_KEY"), "demoHint": _env("DEMO_HINT") == "1"}


@app.get("/api/token")
def token(request: Request, authorization: str | None = Header(default=None)):
    _rate_limit(request.client.host if request.client else "unknown")
    identity, room, authed = f"visitor-{uuid.uuid4().hex[:10]}", f"visitor-{uuid.uuid4().hex[:8]}", False
    if authorization:
        if not authorization.lower().startswith("bearer "):
            raise HTTPException(401, "Bad authorization header")
        user = verify_user(authorization[7:].strip())
        if not user or not user.get("id"):
            raise HTTPException(401, "Your session has expired. Please sign in again.")
        identity, room, authed = user["id"], f"member-{uuid.uuid4().hex[:10]}", True
    jwt = (
        api.AccessToken(_env("LIVEKIT_API_KEY"), _env("LIVEKIT_API_SECRET"))
        .with_identity(identity)
        .with_grants(api.VideoGrants(room_join=True, room=room))
        .to_jwt()
    )
    return {"url": _env("LIVEKIT_URL"), "token": jwt, "room": room, "authenticated": authed}


if (DIST / "assets").exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")


@app.get("/")
def index():
    page = DIST / "index.html"
    if page.exists():
        return FileResponse(page)
    return HTMLResponse("<h1>Frontend not built</h1><p>Run: <code>cd frontend &amp;&amp; npm install &amp;&amp; npm run build</code></p>", status_code=503)


@app.get("/{name}")
def root_file(name: str):
    f = DIST / name
    if f.is_file() and f.parent == DIST:
        return FileResponse(f)
    return HTMLResponse("Not found", status_code=404)
