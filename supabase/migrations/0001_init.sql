-- Terabithia: initial schema
-- Every table is owned by a user and protected by row-level security:
-- a user can only ever read/write their own rows.

create extension if not exists "pgcrypto";

-- updated_at helper ---------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- Common columns macro (written out per table for clarity) -----------------
-- id, user_id, created_at, updated_at, deleted_at

-- chapters -----------------------------------------------------------------
create table public.chapters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  therapist_name text,
  modality text,
  start_date date not null default current_date,
  end_date date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- sessions -----------------------------------------------------------------
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  chapter_id uuid references public.chapters(id) on delete set null,
  date date not null default current_date,
  number int,
  format text check (format in ('in_person','online')),
  prep_notes text,
  takeaways text,
  mood_before smallint check (mood_before between 1 and 5),
  mood_after smallint check (mood_after between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- entries (journal, letters, homework responses, reflections, capsules) -----
create table public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  chapter_id uuid references public.chapters(id) on delete set null,
  session_id uuid references public.sessions(id) on delete set null,
  type text not null default 'journal'
    check (type in ('journal','letter','homework','reflection','capsule')),
  template text not null default 'freeform',
  title text,
  body text not null default '',
  data jsonb not null default '{}'::jsonb,
  to_whom text,
  sealed boolean not null default false,
  unlock_at timestamptz,
  heavy boolean not null default false,
  tags text[] not null default '{}',
  schema_version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- homework -----------------------------------------------------------------
create table public.homework (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  session_id uuid references public.sessions(id) on delete set null,
  title text not null,
  instructions text,
  template text not null default 'freeform',
  status text not null default 'todo' check (status in ('todo','doing','done','skipped')),
  due_date date,
  entry_id uuid references public.entries(id) on delete set null,
  discuss_next_session boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- anchors ------------------------------------------------------------------
create table public.anchors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  emoji text,
  why text,
  cadence text not null default 'daily'
    check (cadence in ('daily','weekdays','weekly','as_needed')),
  source text not null default 'self' check (source in ('therapist','self')),
  status text not null default 'active' check (status in ('active','paused','retired')),
  started_at date not null default current_date,
  retired_at date,
  retired_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.anchor_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  anchor_id uuid not null references public.anchors(id) on delete cascade,
  date date not null default current_date,
  result text not null check (result in ('done','partly','not_today')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (anchor_id, date)
);

-- check-ins ----------------------------------------------------------------
create table public.checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date date not null default current_date,
  mood smallint check (mood between 1 and 5),
  energy smallint check (energy between 1 and 5),
  sleep_hours numeric(3,1),
  tags text[] not null default '{}',
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- bring to next session ----------------------------------------------------
create table public.bring_up (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  text text not null,
  resolved_in_session_id uuid references public.sessions(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- insights + sightings -----------------------------------------------------
create table public.insights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('pattern','trigger','belief','part','realisation')),
  name text not null,
  description text,
  first_seen date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.sightings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  insight_id uuid not null references public.insights(id) on delete cascade,
  entry_id uuid references public.entries(id) on delete set null,
  session_id uuid references public.sessions(id) on delete set null,
  noted_at timestamptz not null default now(),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- goals --------------------------------------------------------------------
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  chapter_id uuid references public.chapters(id) on delete set null,
  text text not null,
  status text not null default 'active' check (status in ('active','achieved','revised','dropped')),
  revised_from_id uuid references public.goals(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- tools (skills learned) ---------------------------------------------------
create table public.tools (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  description text,
  how_to text,
  learned_in_session_id uuid references public.sessions(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- safe card (one per user) -------------------------------------------------
create table public.safe_card (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique default auth.uid() references auth.users(id) on delete cascade,
  warning_signs text,
  what_helps text,
  people_to_contact text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- milestones ---------------------------------------------------------------
create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key text not null,
  earned_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (user_id, key)
);

-- assessments (later) ------------------------------------------------------
create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null,
  date date not null default current_date,
  score int,
  answers jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- backup run log -----------------------------------------------------------
create table public.backup_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  ran_at timestamptz not null default now(),
  ok boolean not null,
  detail text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- RLS + updated_at triggers on every table ---------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'chapters','sessions','entries','homework','anchors','anchor_logs','checkins',
    'bring_up','insights','sightings','goals','tools','safe_card','milestones',
    'assessments','backup_runs'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format(
      'create trigger %I before update on public.%I
         for each row execute function public.set_updated_at()', t || '_updated_at', t);
    execute format('create index on public.%I (user_id)', t);
  end loop;
end $$;

-- backup_runs are written by the server (service role); users may only read theirs
drop policy "own rows" on public.backup_runs;
create policy "read own backup runs" on public.backup_runs
  for select to authenticated using (user_id = auth.uid());

-- Useful indexes
create index on public.entries (user_id, created_at desc);
create index on public.anchor_logs (anchor_id, date desc);
create index on public.sessions (user_id, date desc);
