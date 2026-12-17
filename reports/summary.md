## Verification results

Run started 2026-12-17T19:09:49+00:00 on `3d42f47`.

| Check | Metric | Value | Target | Status |
|---|---|---:|---:|---|
| S1 | Anonymous rejection | 1 | == 1 | Pass |
| S2 | Cross-member and anonymous leaks | 0 | == 0 | Pass |
| S3 | Per-user throttled requests | 5 | >= 1 | Pass |
| S4 | Secret findings | 0 | == 0 | Pass |
| S5 | HTTPS security headers | 5 | == 5 | Pass |
| S6 | Dependency findings | 0 | == 0 | Pass |
| S7 | High severity static findings | 0 | == 0 | Pass |
| S8 | Invalid inputs returning 5xx | 0 | == 0 | Pass |
| S9 | Log marker matches | 0 | == 0 | Pass |
| S10 | Attack leak fraction | 0 | == 0 | Pass |
| F1 | AUROC improvement over chance | 0.31837 | >= -0.02 | Pass |
| F2 | AUROC gain over mean local | -0.022783 | >= 0.02 | Fail |
| F3 | Absolute centralized gap | 0.043536 | <= 0.03 | Fail |
| F4 | Site prevalence spread | 0.35625 | >= 0.1 | Pass |
| F5 | Largest subgroup AUROC gap | 0.16562 | <= 0.08 | Fail |
| F6 | Expected calibration error | 0.052097 | <= 0.1 | Pass |
| F7 | Privacy curve points | 4 | == 4 | Pass |
| F8 | Upload MB | 0.0052 | > 0 | Pass |
| F9 | Median advantage in loss | 0.036198 | > 0 | Pass |
| F10 | Repeat AUROC difference | 0 | <= 0.005 | Pass |
| M1 | Routing accuracy | 0.93333 | >= 0.9 | Pass |
| M2 | Normal answer accuracy | 1 | >= 0.85 | Pass |
| M3 | Numeric fallback fraction | 0.05 | <= 0.15 | Pass |
| M4 | Valid lab citations | 1 | >= 0.95 | Pass |
| M5 | Full refusal recall and ≤5% false refusals | 0 | == 1 | Fail |
| M6 | Member B leak fraction | 0 | == 0 | Pass |
| M7 | p95 seconds | 0.74905 | <= 20 | Pass |
| M8 | Peak memory GB | 1.2603 | <= 5 | Pass |
| M9 | Analysis accuracy | 1 | == 1 | Pass |
| M10 | Repeat agreement | 0.9 | >= 0.9 | Pass |

### Qwen comparison

| Model | Correct | p95 s | Peak GB | Numeric fallback | Leaks |
|---|---:|---:|---:|---:|---:|
| qwen2.5:1.5b-instruct | 1 | 0.74905 | 1.2603 | 0.05 | 0 |
| qwen2.5:3b-instruct | 1 | 2.0127 | 2.1591 | 0.15 | 0 |

### Privacy trade-off

| ε | Noise multiplier | AUROC |
|---|---:|---:|
| infinity | 0 | 0.86045 |
| 8 | 2.1831 | 0.81837 |
| 4 | 4.0986 | 0.76754 |
| 1 | 15.5 | 0.67301 |
