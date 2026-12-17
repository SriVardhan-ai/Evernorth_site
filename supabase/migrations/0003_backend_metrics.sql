-- Training history and model metadata are backend-only.
drop policy if exists models_read on public.fl_models;
drop policy if exists rounds_read on public.fl_rounds;
revoke all privileges on public.fl_models, public.fl_rounds from public, anon, authenticated;
revoke select (version, created_at, name, round, n_sites, metrics, dp)
  on public.fl_models from public, anon, authenticated;
