import os, sys, time
sys.path.insert(0, os.path.dirname(__file__)); sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
import localdb
srv = localdb.pg(); localdb.start_postgrest()
os.environ["SUPABASE_REST_URL"] = f"http://localhost:{localdb.PORT}"
os.environ["SUPABASE_SERVICE_ROLE_KEY"] = localdb.SERVICE()
from common.rest import Rest
from common import member_data as m
rest = Rest()
ana = rest.select("patients", "id,auth_user_id", {"member_id": "eq.EVN-SL-48213"})[0]
print("member_by_auth_id:", m.member_by_auth_id(rest, ana["auth_user_id"]))
pid = ana["id"]
for name, fn in [("POLICY", lambda: m.policy_summary(rest, pid)), ("CLAIMS rejected", lambda: m.claims_summary(rest, pid, "rejected")),
                 ("CLAIMS review", lambda: m.claims_summary(rest, pid, "review")), ("LABS", lambda: m.lab_summary(rest, pid)),
                 ("LAB trend", lambda: m.lab_summary(rest, pid, "hba1c")), ("RISK", lambda: m.risk_summary(rest, pid)),
                 ("PROFILE", lambda: m.health_profile(rest, pid)), ("TICKET", lambda: m.open_ticket(rest, pid, "Dental claim rejected, wants a human"))]:
    print(f"\n[{name}]\n{fn()}")
print("\n", m.inr(113400), m.inr(5000000), m.inr(999), m.inr(1234567))
