import base64, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
os.environ.update(LIVEKIT_URL="wss://x.livekit.cloud", LIVEKIT_API_KEY="devkey", LIVEKIT_API_SECRET="s" * 40,
                  SUPABASE_URL="https://abc.supabase.co", SUPABASE_ANON_KEY="anon")
from fastapi.testclient import TestClient
import server

def claims(tok):
    p = tok.split(".")[1]; return json.loads(base64.urlsafe_b64decode(p + "=" * (-len(p) % 4)))
c = TestClient(server.app); ok = True
def check(n, v):
    global ok; ok &= bool(v); print(("PASS " if v else "FAIL ") + n)

server.verify_user = lambda t: {"id": "11111111-2222-3333-4444-555555555555", "email": "a@b.c"} if t == "good" else None
r = c.get("/api/config").json(); check("config exposes only url + anon key", set(r) == {"supabaseUrl", "anonKey", "demoHint"} and r["anonKey"] == "anon")
r = c.get("/api/token").json(); cl = claims(r["token"])
check("visitor gets a visitor- identity", cl["sub"].startswith("visitor-") and r["authenticated"] is False)
r = c.get("/api/token", headers={"Authorization": "Bearer good"}).json(); cl = claims(r["token"])
check("member token is signed with the verified user id", cl["sub"] == "11111111-2222-3333-4444-555555555555" and r["authenticated"] is True)
check("member room is private to them", cl["video"]["room"].startswith("member-") and cl["video"]["roomJoin"] is True)
check("bad token -> 401", c.get("/api/token", headers={"Authorization": "Bearer nope"}).status_code == 401)
check("malformed header -> 401", c.get("/api/token", headers={"Authorization": "Basic xyz"}).status_code == 401)
server._hits.clear()
codes = [c.get("/api/token").status_code for _ in range(22)]
check("rate limit kicks in after 20 requests/min", codes.count(429) >= 2)
print("\nALL PASSED" if ok else "\nFAILURES"); sys.exit(0 if ok else 1)
