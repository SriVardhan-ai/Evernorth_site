These tests need a local Postgres and PostgREST, which stand in for a Supabase project:
`pip install pgserver "psycopg[binary]" httpx numpy fastapi livekit-api python-dotenv`, plus the PostgREST binary
(github.com/PostgREST/postgrest/releases) at `/home/claude/tools/postgrest` (edit the paths in `localdb.py`).
`local_shim.sql` recreates Supabase's `auth` schema and roles, then run `supabase/migrations/0001_init.sql`.
Seed with `data_gen/seed.py` (use a stub for the auth admin call, as the tests do), run `federated/run.py`, then:
  python tests/test_rls.py        python tests/test_server.py        python tests/check_member_data.py
  node tests/test_api.mjs         (needs the frontend's node_modules; run from `frontend/` with TOKEN env vars)
