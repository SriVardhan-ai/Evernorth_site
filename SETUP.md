# Run the member portal

Use Python 3.12, Node 22.22.2 or later, Git, Gitleaks and Ollama. From the checkout root run

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -e '.[verify]'
(cd frontend && npm ci && npm run build)
cp -n .env.example .env
```

## Connect a synthetic Supabase project

Apply the SQL files in supabase/migrations in numeric order. Apply only outstanding migrations. Migration 0003 restricts training results to the backend. Set the Auth redirect URL to http://localhost:8000. Keep email confirmation enabled. Set SUPABASE_URL to the HTTPS project URL and SUPABASE_ANON_KEY to its publishable or legacy anon key. Set METRICS_TOKEN to a separate random secret. An empty token disables metrics access.

Use a separate environment for seeding and training. Only these processes need SUPABASE_SERVICE_ROLE_KEY. Use an empty demo database for the first seed. Never commit .env.

```sh
python -m data_gen.seed
python -m federated.run --rounds 20 --benchmark
```

The optional background worker runs with `python -m federated.worker`. Its default Gaussian multiplier is 3. Keep training credentials out of the portal process.

## Run and verify

For the trained assistant, see [local training](training/README.md). For the baseline comparison, start Ollama on loopback and run the commands below. The two downloads total about 3 GB. Only the selected model is needed for ordinary chat. Verification also needs network access to the dependency advisory services.

```sh
ollama pull qwen2.5:1.5b-instruct
ollama pull qwen2.5:3b-instruct
python -m unittest discover -s tests -p test_server.py
python -m verify.runner --suite all
uvicorn server:app --port 8000
```

Open http://localhost:8000 and sign in with a seeded account. Use Chat to ask for a lab report, then ask a follow-up. Operators can review evidence in reports/latest.json. A local preview without Supabase has no authenticated API access. The committed report can be viewed without rerunning the suites.

Leave both the Supabase URL and public key blank for an offline demo. A partial configuration prevents startup. With MLX installed, run `python -m training.benchmark` for a synthetic portal benchmark. Open `reports/verification.html` locally for the backend checks.
