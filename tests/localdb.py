"""Start a local Postgres + PostgREST that behaves like a Supabase project's data API (test helper)."""
import base64, hashlib, hmac, json, os, pathlib, subprocess, time, uuid

PGDATA = pathlib.Path("/home/claude/pgdata")
SECRET = "test-secret-test-secret-test-secret-123456"
PORT = 3000


def b64(b): return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def jwt(claims: dict) -> str:
    h = b64(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
    p = b64(json.dumps({"exp": int(time.time()) + 3600, **claims}).encode())
    sig = b64(hmac.new(SECRET.encode(), f"{h}.{p}".encode(), hashlib.sha256).digest())
    return f"{h}.{p}.{sig}"


SERVICE = lambda: jwt({"role": "service_role"})
ANON = lambda: jwt({"role": "anon"})
USER = lambda uid: jwt({"role": "authenticated", "sub": str(uid)})


def pg():
    import pgserver
    return pgserver.get_server(PGDATA, cleanup_mode=None)


def start_postgrest():
    import httpx
    try:
        if httpx.get(f"http://localhost:{PORT}/", timeout=1).status_code < 500:
            return                      # already running
    except Exception:
        pass
    cfg = pathlib.Path("/home/claude/postgrest.conf")
    cfg.write_text(f'''db-uri = "postgresql://authenticator@/postgres?host={PGDATA}"
db-schemas = "public"
db-anon-role = "anon"
jwt-secret = "{SECRET}"
server-port = {PORT}
''')
    subprocess.Popen(["/home/claude/tools/postgrest", str(cfg)], stdout=open("/home/claude/postgrest.log", "w"), stderr=subprocess.STDOUT, start_new_session=True)
    import httpx
    for _ in range(40):
        try:
            if httpx.get(f"http://localhost:{PORT}/", timeout=1).status_code < 500:
                return
        except Exception:
            time.sleep(0.25)
    raise RuntimeError(open("/home/claude/postgrest.log").read())
