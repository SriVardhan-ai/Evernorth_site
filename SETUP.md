# Setup guide

Everything runs from this folder. You need Python 3.12+, and (only if you edit the website) Node 18+.

## 1. Create the Supabase project (5 minutes)
1. Create a free project at supabase.com. Note the **Project URL**, the **anon** key and the **service_role** key (Project Settings, API).
2. Open **SQL Editor**, paste all of `supabase/migrations/0001_init.sql`, and run it. This creates the tables, the row-level security
   policies (each member can read only their own rows, and cannot write) and the `claim_membership` function.
3. **Authentication > Providers > Email**: for a quick demo turn **Confirm email** off (leave it on for real use).
4. **Authentication > URL Configuration**: set **Site URL** to `http://localhost:8000` and add the same URL under Redirect URLs.

## 2. Configure
```bash
cp .env.example .env     # fill in Supabase, LiveKit and Groq values
python3 -m venv .venv && source .venv/bin/activate
pip install -e .
```

## 3. Load the data, then train the first model
```bash
python -m data_gen.seed --reset          # about 1,500 synthetic members, labs, claims; creates 6 demo sign-ins
python -m federated.run --rounds 20 --benchmark     # first federated training run + risk scores (takes a few seconds)
python ingest.py                          # builds the document index the agent uses for plan questions
```
The seed script prints the demo sign-ins (password `Demo@1234`) and a few unclaimed member IDs with dates of birth, so you can
test **Create account** (sign up, then link with member ID + date of birth).

## 4. Run
Open three terminals in this folder (activate `.venv` in each):
```bash
python -m voice_agent.main dev                 # the LiveKit agent
python -m federated.worker                     # federated learning in the background (retrains every FL_INTERVAL_MINUTES)
uvicorn server:app --reload --port 8000        # the website + token server
```
Open http://localhost:8000 and sign in with `ananya.rao@example.com` / `Demo@1234`.

## What each part does
| Part | Where | Notes |
|---|---|---|
| Database + security | `supabase/migrations/0001_init.sql` | Members read only their own rows. Training labels and model weights are not readable by members. |
| Data | `data_gen/` | Synthetic. See "About the data". |
| Federated learning | `federated/` | 5 hospital sites train locally; only parameters are averaged (FedAvg). Optional clipping + Gaussian noise. |
| Agent | `voice_agent/`, `langchain_agent/`, `common/member_data.py` | After sign-in, the agent can read the caller's own policy, claims, labs and risk. Visitors get plan information only. |
| Website | `frontend/` | React. `frontend/dist` is prebuilt, so Node is not needed to run it. |
| Server | `server.py` | Verifies the Supabase login before issuing the LiveKit token, so the caller's identity cannot be forged. |

## About the data
Real patient, claim and lab records are protected health information and cannot be used here. The records are synthetic:
distributions follow published adult population statistics, lab values are correlated and drift over time, and a 12-month
event label depends on the measured features, so the federated model has a real signal to learn. To use a recognised public
generator instead, Synthea (open source) exports patients, observations and claims as CSV; map them to the tables in the migration.

## Federated learning, honestly
- It matches the pooled benchmark (the `--benchmark` flag prints both) because FedAvg on a linear model is close to pooled training.
  Local-only models per site are printed too, so you can see what federation adds for small sites.
- Each site's scoring and training code lives in `federated/client.py`. In this demo all sites read from one Supabase project
  (filtered by `site_id`); in a real deployment each hospital runs the client on its own infrastructure and sends only parameters.
- Privacy noise (`FL_DP_SIGMA`) is optional and the epsilon is reported as computed. With only 5 sites the guarantee is weak
  (epsilon in the hundreds at low noise), so treat it as a demonstration of the mechanism, not a privacy promise.

## Privacy checklist before using real data
- Signing a business associate agreement (HIPAA) or equivalent with LiveKit, the speech providers and the LLM provider, or run the LLM
  locally (`LLM_BASE_URL`) and the speech models locally. Audio and the text of tool results otherwise leave your network.
- Keep `SUPABASE_SERVICE_ROLE_KEY` out of the browser and out of Git. Serve over HTTPS. Turn off `DEMO_HINT`.
- `claim_membership` limits wrong guesses to 5 per hour per login, but member ID + date of birth is weak proof of identity.
  Add a verification step (a code sent to the phone or email on file) before real use.
- Add audit logging, a retention policy, and consent text, and have a compliance reviewer sign off.

## Tests (optional)
`tests/` contains checks that ran against a local Postgres + PostgREST while this was built: `test_rls.py` (security policies),
`test_server.py` (token endpoint), `check_member_data.py` (agent data tools) and `test_api.mjs` (the website's data layer).
See `tests/README.md`.
