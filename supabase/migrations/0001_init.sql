-- Evernorth member portal: schema, row-level security, and the membership-claim function.
-- Run in the Supabase SQL editor (or `supabase db push`). All data is synthetic.

create schema if not exists private;

-- ------------------------------------------------------------------ reference data
create table public.sites (
  id    text primary key,
  name  text not null,
  city  text not null
);

create table public.plans (
  id          text primary key,
  name        text not null,
  sum_insured integer not null,
  premium     integer not null,
  audience    text[] not null default '{}',
  blurb       text,
  features    text[] not null default '{}',
  maternity   integer,
  opd         integer,
  sort        integer not null default 0
);

-- ------------------------------------------------------------------ people
create table public.patients (
  id                     uuid primary key default gen_random_uuid(),
  auth_user_id           uuid unique references auth.users (id) on delete set null,
  site_id                text not null references public.sites (id),
  member_id              text not null unique,
  full_name              text not null,
  dob                    date not null,
  sex                    text not null check (sex in ('Female', 'Male', 'Other')),
  height_cm              numeric(5, 1),
  blood_group            text,
  phone_masked           text,
  plan_id                text references public.plans (id),
  next_premium_on        date,
  smoker                 boolean not null default false,
  family_history         boolean not null default false,
  conditions             text[] not null default '{}',
  allergies              text[] not null default '{}',
  medications            text[] not null default '{}',
  emergency_name         text,
  emergency_relation     text,
  emergency_phone_masked text,
  last_visit_on          date,
  last_visit_with        text,
  created_at             timestamptz not null default now()
);
create index patients_site_idx on public.patients (site_id);

create table public.vitals (
  id           bigint generated always as identity primary key,
  patient_id   uuid not null references public.patients (id) on delete cascade,
  measured_on  date not null,
  systolic     integer,
  diastolic    integer,
  resting_hr   integer,
  spo2         integer,
  bmi          numeric(4, 1),
  steps_per_day integer
);
create index vitals_patient_idx on public.vitals (patient_id, measured_on desc);

create table public.lab_reports (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references public.patients (id) on delete cascade,
  report_on   date not null,
  lab         text not null,
  ordered_by  text,
  title       text not null,
  summary     text
);
create index lab_reports_patient_idx on public.lab_reports (patient_id, report_on desc);

create table public.lab_results (
  id          bigint generated always as identity primary key,
  report_id   uuid not null references public.lab_reports (id) on delete cascade,
  patient_id  uuid not null references public.patients (id) on delete cascade,
  test_key    text not null,
  name        text not null,
  unit        text not null,
  value       numeric not null,
  ref_low     numeric,
  ref_high    numeric,
  ref_text    text
);
create index lab_results_report_idx  on public.lab_results (report_id);
create index lab_results_patient_idx on public.lab_results (patient_id);

create table public.claims (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references public.patients (id) on delete cascade,
  claim_no    text not null unique,
  filed_on    date not null,
  provider    text not null,
  description text not null,
  claimed     integer not null check (claimed >= 0),
  approved    integer check (approved >= 0),
  status      text not null check (status in ('review', 'paid', 'rejected')),
  steps       text[] not null default '{}',
  reached     integer not null default 0,
  note        text
);
create index claims_patient_idx on public.claims (patient_id, filed_on desc);

-- ------------------------------------------------------------------ federated learning
-- The training label lives apart from everything members can read.
create table public.outcomes (
  patient_id uuid primary key references public.patients (id) on delete cascade,
  event_12m  boolean not null
);

create table public.fl_models (
  version        integer primary key,
  created_at     timestamptz not null default now(),
  name           text not null,
  round          integer not null,
  n_sites        integer not null,
  feature_names  text[] not null,
  weights        double precision[] not null,
  bias           double precision not null,
  metrics        jsonb not null default '{}'::jsonb,
  dp             jsonb not null default '{}'::jsonb
);

create table public.fl_rounds (
  id            bigint generated always as identity primary key,
  model_version integer not null,
  round         integer not null,
  n_sites       integer not null,
  auc           numeric(6, 4),
  loss          numeric(8, 5),
  epsilon       numeric(10, 2),
  sites         jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);
create index fl_rounds_idx on public.fl_rounds (model_version, round);

create table public.risk_scores (
  id            bigint generated always as identity primary key,
  patient_id    uuid not null references public.patients (id) on delete cascade,
  model_version integer not null,
  as_of         date not null,
  score         numeric(6, 4) not null,
  level         text not null check (level in ('Low', 'Moderate', 'High')),
  factors       jsonb not null default '[]'::jsonb,
  computed_at   timestamptz not null default now(),
  unique (patient_id, model_version, as_of)
);
create index risk_scores_patient_idx on public.risk_scores (patient_id, as_of desc);

create table public.support_tickets (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete cascade,
  reason     text not null,
  channel    text not null default 'assistant',
  status     text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now()
);

create table public.claim_attempts (
  id      bigint generated always as identity primary key,
  user_id uuid not null,
  at      timestamptz not null default now(),
  ok      boolean not null
);

-- ------------------------------------------------------------------ row-level security
create or replace function private.my_patient_id()
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.patients where auth_user_id = auth.uid()
$$;
revoke all on schema private from public;
grant usage on schema private to authenticated;
revoke all on function private.my_patient_id() from public;
grant execute on function private.my_patient_id() to authenticated;

alter table public.sites          enable row level security;
alter table public.plans          enable row level security;
alter table public.patients       enable row level security;
alter table public.vitals         enable row level security;
alter table public.lab_reports    enable row level security;
alter table public.lab_results    enable row level security;
alter table public.claims         enable row level security;
alter table public.outcomes       enable row level security;
alter table public.fl_models      enable row level security;
alter table public.fl_rounds      enable row level security;
alter table public.risk_scores    enable row level security;
alter table public.claim_attempts enable row level security;
alter table public.support_tickets enable row level security;

create policy plans_read   on public.plans for select to anon, authenticated using (true);
create policy sites_read   on public.sites for select to authenticated using (true);
create policy patients_own on public.patients for select to authenticated
  using (auth_user_id = (select auth.uid()));
create policy vitals_own   on public.vitals      for select to authenticated using (patient_id = (select private.my_patient_id()));
create policy reports_own  on public.lab_reports for select to authenticated using (patient_id = (select private.my_patient_id()));
create policy results_own  on public.lab_results for select to authenticated using (patient_id = (select private.my_patient_id()));
create policy claims_own   on public.claims      for select to authenticated using (patient_id = (select private.my_patient_id()));
create policy risk_own     on public.risk_scores for select to authenticated using (patient_id = (select private.my_patient_id()));
create policy tickets_own on public.support_tickets for select to authenticated using (patient_id = (select private.my_patient_id()));
create policy models_read  on public.fl_models  for select to authenticated using (true);
create policy rounds_read  on public.fl_rounds  for select to authenticated using (true);
-- outcomes and claim_attempts: no policy, so no access except the service role.

-- Members can read, never write. (Service role bypasses RLS and is used by the seed script, the FL worker and the agent.)
revoke all on all tables in schema public from anon, authenticated;
grant select on public.plans to anon, authenticated;
grant select on public.sites, public.patients, public.vitals, public.lab_reports, public.lab_results,
                public.claims, public.risk_scores, public.fl_rounds, public.support_tickets to authenticated;
-- model weights stay server-side; members may read only the descriptive columns
grant select (version, created_at, name, round, n_sites, metrics, dp) on public.fl_models to authenticated;

-- ------------------------------------------------------------------ link a sign-in to a member record
create or replace function public.claim_membership(p_member_id text, p_dob date)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  n integer;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if exists (select 1 from patients where auth_user_id = uid) then
    return true;
  end if;
  if (select count(*) from claim_attempts where user_id = uid and not ok and at > now() - interval '1 hour') >= 5 then
    raise exception 'too many attempts, try again later' using errcode = '54000';
  end if;
  update patients set auth_user_id = uid
   where member_id = upper(trim(p_member_id)) and dob = p_dob and auth_user_id is null;
  get diagnostics n = row_count;
  insert into claim_attempts (user_id, ok) values (uid, n = 1);
  return n = 1;
end $$;
revoke all on function public.claim_membership(text, date) from public, anon;
grant execute on function public.claim_membership(text, date) to authenticated;
