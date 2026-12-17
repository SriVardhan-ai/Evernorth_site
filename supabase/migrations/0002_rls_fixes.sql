-- Keep membership lookup independent of objects created in the public schema.
alter function private.my_patient_id() set search_path = pg_catalog;
alter function public.claim_membership(text,date) set search_path = pg_catalog, public, pg_temp;
revoke create on schema public from public, anon, authenticated;
revoke all on public.patients, public.vitals, public.lab_results, public.lab_reports,
 public.claims, public.support_tickets, public.risk_scores from anon;
revoke all on public.outcomes, public.claim_attempts from anon, authenticated;
