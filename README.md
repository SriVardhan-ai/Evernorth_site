# Evernorth Health Services: member portal with Supabase, federated learning and a LiveKit agent (student demo)

A responsive React website where members sign in (Supabase Auth), see their health dashboard, risk level, lab reports with
summaries, claim history and profile, and talk or type to a LiveKit assistant that can read **their own** records.
A background worker trains the risk model with federated learning across five hospital sites. All data is synthetic.

**Start with [SETUP.md](SETUP.md).**

```
.
├── SETUP.md                       step-by-step: Supabase, data, federated model, run
├── .env.example                   every setting in one place
├── supabase/migrations/0001_init.sql   tables, row-level security, claim_membership()
├── data_gen/                      synthetic members, vitals, labs, claims  (+ seed.py loads them into Supabase)
├── federated/                     FedAvg across 5 sites, optional DP noise, risk scoring, background worker
├── common/                        PostgREST client + the member-data functions the agent uses
├── voice_agent/, langchain_agent/ LiveKit agent; signed-in callers get their own data tools
├── server.py                      serves the site; verifies the Supabase login before issuing LiveKit tokens
├── frontend/                      React (Vite). dist/ is prebuilt, so Node is not needed to run it
├── data/seed/                     sample CSVs (600 members) for inspection
└── tests/                         checks that ran against a local Postgres + PostgREST
```

Quick run (after SETUP.md steps 1 to 3):
```bash
python -m voice_agent.main dev                 # agent
python -m federated.worker                     # background federated training
uvicorn server:app --reload --port 8000        # website, then open http://localhost:8000
```
Without Supabase settings the site runs in **demo mode** with built-in sample data (sign in with `ananya.rao@example.com` / `Demo@1234`).

Edit the website (Node 18+): `cd frontend && npm install && npm run dev` (hot reload on :5173), `npm run build` to refresh `dist/`.
