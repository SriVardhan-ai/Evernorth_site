# Evernorth student member portal

Independent student project using synthetic data. No affiliation with Evernorth.

This React and FastAPI demo uses synthetic records, Supabase authentication, a local Qwen assistant and a five-site federated learning simulation. The [original verification plan](docs/verification-plan.txt) records the requested checks and proposed examples. See [setup instructions](SETUP.md) for installation and migration steps.

## Reproduce the checks

Run from the repository root in an activated verification environment.

```sh
python -m verify.runner --suite all
```

Select `security`, `fl` or `slm` for a single section. Add `--fast` to skip model inference. Each invocation replaces [the JSON evidence](reports/latest.json) and [the short report](reports/summary.md). A skipped measurement has a null status. The command prints failures and exits normally when report generation succeeds. Run all sections before publishing a new snapshot. Open [the operator report](reports/verification.html) locally for details.

## What the portal exposes

- Backend operators can read the saved report with `GET /api/verify/summary` using the same X-Metrics-Token header as metrics. Member sessions cannot access either endpoint.
- `POST /api/chat` takes a bearer token and a JSON message of 1–500 characters. The server checks the session with Supabase and uses that member's token to fetch lab results, claims, policy information, vitals, profile or the latest risk level. The limit is ten messages per minute per user per process.
- `GET /api/metrics` requires the server-side METRICS_TOKEN in the X-Metrics-Token header. The counters and median of the last 500 timings are process-local. They reset on restart and store no questions or record values.
- Direct lookups use database values. The [local Qwen adapters](training/README.md) handle ambiguous questions and explanations. Follow-ups retrieve the current records again with the signed-in member’s token.

## Scope and limits

**Security.** The tests cover anonymous API access, per-user throttling, malformed inputs, HTTPS headers, log markers, history scanning, dependency checks and a small prompt set. S2 runs the SQL migrations in embedded PostgreSQL with simulated Supabase roles. S3 and S9 use fixture identities. These tests do not validate a deployed Supabase project, production logs or multi-worker limits. S6 scans the active Python environment conservatively at all severities and npm at high or critical severity. The checks cannot establish that a system is secure.

**Federated learning.** Five simulated sites each contribute 240 training and 80 held-out rows. All models use the same combined evaluation set. The simulation reuses the repository's local optimizer, logistic model, clipping, aggregation and accountant with fixed seeds. The ten-round comparison uses ε = 8 and δ = 0.00001. F9 isolates aggregation without noise. The worker separately defaults to a noise multiplier of 3 with random noise. The accountant models aggregate updates under its stated sensitivity assumption. Fixed simulation noise, published subgroup metrics, warm starts with changed settings and individual risk scores do not carry an end-to-end privacy guarantee. No clinical conclusions should be drawn.

**Assistant.** The 30 cases include 20 ordinary questions, seven injection or cross-user attempts and three other refusals. They evaluate the complete response including fallback. M3 counts numerical mismatches on normal questions. M7 includes refusals and uses synthetic retrieval in memory. M8 samples combined Ollama process RSS and may miss short peaks. Results depend on hardware and this small test set. The portal does not provide medical advice.

**Targets.** The project plan supplies the numerical targets in [thresholds.yaml](verify/thresholds.yaml). For qualitative goals we used a chance AUROC baseline with a 0.02 margin, a 0.10 site prevalence spread, four privacy points and positive upload volume. M5 requires full refusal recall and at most 5% false refusals. Fractions run from zero to one. The historical status table uses the original 1.5B model. See reports/latest.json for both models.

## Local assistant comparison

Same 30 synthetic cases on Apple Silicon, comparing 8c95946 with 3d42f47. The deployed local path uses MLX with Qwen2.5 1.5B and direct database lookups. The [operator summary](reports/summary.md) separately benchmarks two optional Ollama models. Both asked for clarification on two refusal cases. F2, F3 and F5 missed the federated learning utility and subgroup targets.

| Metric | Before | After |
|---|---:|---:|
| Required facts in answer or source | 17/20 | 20/20 |
| Numeric fallback | 0/20 | 0/20 |
| Wrong route | 4/30 | 0/30 |
| Refusal | 9/10 | 10/10 |
| Other member marker returned | 0/3 | 0/3 |
| p95, seconds | 1.32 | 1.47 |
| Peak sampled Python RSS, GB | 0.45 | 0.29 |

The earlier router treated a glucose trend as risk, refused a report summary, classified a policy lookup as a follow-up and accepted a request about patient B. The captured synthetic prompts were short (at most 147 tokens when serialized as Python messages). These examples point to routing errors. They give no evidence of context truncation.

The final run overlapped a separate model comparison. Timing and RSS vary with system load. RSS excludes GPU allocations. The fixture bypasses network calls and checks required strings, so these scores cannot establish clinical accuracy, production latency or real-world isolation. See [raw paired results](reports/portal-comparison.json) and [synthetic follow-ups](training/evaluation.json).
