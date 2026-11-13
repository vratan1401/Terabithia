-- Terabithia: per-user profile (play mode, character, pet companion)
-- Run once in the Supabase SQL editor after 0001_init.sql.

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique default auth.uid() references auth.users(id) on delete cascade,
  -- 'therapist' = therapy-guided (sessions, "from my therapist" wording)
  -- 'self'      = self-guided: no therapist mentions anywhere
  guide_mode text not null default 'therapist' check (guide_mode in ('therapist','self')),
  character_gender text check (character_gender in ('girl','boy')),
  pet_species text check (pet_species in ('cat','dog')),
  pet_coat text,
  pet_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

alter table public.profiles enable row level security;
create policy "own rows" on public.profiles for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
