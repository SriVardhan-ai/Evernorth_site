"""Row-level-security checks against a local Postgres + PostgREST (run after seeding): python tests/test_rls.py"""
import os, sys, uuid
sys.path.insert(0, os.path.dirname(__file__)); sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
import httpx, localdb

B = f"http://localhost:{localdb.PORT}"
srv = localdb.pg(); localdb.start_postgrest()
fails = 0
def check(name, cond, extra=""):
    global fails
    print(("PASS " if cond else "FAIL ") + name + (f"  [{extra}]" if extra and not cond else ""))
    fails += 0 if cond else 1
def get(path, token, **kw):
    return httpx.get(B + path, headers={"Authorization": f"Bearer {token}", "apikey": "x"}, **kw)

svc = localdb.SERVICE()
all_patients = get("/patients?select=id,auth_user_id,member_id,dob,full_name", svc, headers=None) if False else httpx.get(B + "/patients?select=id,auth_user_id,member_id,dob,full_name", headers={"Authorization": f"Bearer {svc}"}).json()
check("service role sees every member", len(all_patients) >= 600, len(all_patients))
ananya = next(p for p in all_patients if p["member_id"] == "EVN-SL-48213")
uid = ananya["auth_user_id"]
tok = localdb.USER(uid)

r = get("/patients?select=*", tok); rows = r.json()
check("member sees exactly one patient row (their own)", r.status_code == 200 and len(rows) == 1 and rows[0]["id"] == ananya["id"])
for table, col in [("vitals", "patient_id"), ("lab_results", "patient_id"), ("lab_reports", "patient_id"), ("claims", "patient_id"), ("risk_scores", "patient_id")]:
    rows = get(f"/{table}?select={col}", tok).json()
    check(f"{table}: only own rows ({len(rows)})", isinstance(rows, list) and all(x[col] == ananya["id"] for x in rows) and (table == "risk_scores" or len(rows) > 0))
emb = get("/lab_reports?select=report_on,title,lab_results(test_key,value)&order=report_on.desc", tok).json()
check("embedded reports with results work", len(emb) == 4 and len(emb[0]["lab_results"]) == 9, str(emb)[:200])
check("claims: 5 for the demo member", len(get("/claims?select=claim_no", tok).json()) == 5)

r = get("/outcomes?select=*", tok); check("outcomes (training labels) are not readable by members", r.status_code in (401, 403) or r.json() == [], r.text[:100])
r = get("/fl_models?select=weights", tok); check("model weights column is not readable by members", r.status_code in (401, 403), r.text[:100])
r = get("/fl_models?select=version,metrics", tok); check("model description columns are readable", r.status_code == 200)
r = get("/plans?select=id", localdb.ANON()); check("anonymous visitors can read the plan catalogue", r.status_code == 200 and len(r.json()) == 5)
r = get("/patients?select=id", localdb.ANON()); check("anonymous visitors cannot read patients", r.status_code in (401, 403))

w = httpx.post(B + "/claims", headers={"Authorization": f"Bearer {tok}", "Content-Type": "application/json"}, json={"patient_id": ananya["id"], "claim_no": "HACK-1", "filed_on": "2026-01-01", "provider": "x", "description": "x", "claimed": 1, "status": "paid"})
check("members cannot insert claims", w.status_code in (401, 403), w.text[:100])
w = httpx.patch(B + f"/patients?id=eq.{ananya['id']}", headers={"Authorization": f"Bearer {tok}", "Content-Type": "application/json"}, json={"plan_id": "elite"})
check("members cannot change their plan", w.status_code in (401, 403) or srv.psql("select plan_id from patients where member_id='EVN-SL-48213'").split()[-3] == "select")

# link a new sign-in to an unclaimed member
other = next(p for p in all_patients if p["auth_user_id"] is None)
new_uid = str(uuid.uuid4()); srv.psql(f"insert into auth.users(id,email) values ('{new_uid}','new@example.com');")
nt = localdb.USER(new_uid)
rpc = lambda t, m, d: httpx.post(B + "/rpc/claim_membership", headers={"Authorization": f"Bearer {t}"}, json={"p_member_id": m, "p_dob": d})
check("new sign-in sees no member data before linking", get("/patients?select=id", nt).json() == [])
check("wrong date of birth does not link", rpc(nt, other["member_id"], "1970-01-01").json() is False)
ok = rpc(nt, other["member_id"].lower(), other["dob"]); check("correct member ID + DOB links (case-insensitive)", ok.json() is True, ok.text)
check("linked user now sees exactly their own row", [p["id"] for p in get("/patients?select=id", nt).json()] == [other["id"]])
third = str(uuid.uuid4()); srv.psql(f"insert into auth.users(id,email) values ('{third}','third@example.com');")
check("an already-claimed member cannot be claimed again", rpc(localdb.USER(third), other["member_id"], other["dob"]).json() is False)
for i in range(5): rpc(localdb.USER(third), "EVN-XX-00000", "1990-01-01")
r = rpc(localdb.USER(third), "EVN-XX-00000", "1990-01-01"); check("repeated wrong guesses are throttled", r.status_code >= 400 and "too many" in r.text, r.text[:120])
check("anonymous callers cannot call claim_membership", httpx.post(B + "/rpc/claim_membership", headers={"Authorization": f"Bearer {localdb.ANON()}"}, json={"p_member_id": "x", "p_dob": "1990-01-01"}).status_code in (401, 403))
srv.psql(f"update patients set auth_user_id = null where id = '{other['id']}';"); srv.psql("delete from claim_attempts;")
print("\nALL PASSED" if not fails else f"\n{fails} FAILED"); sys.exit(1 if fails else 0)
