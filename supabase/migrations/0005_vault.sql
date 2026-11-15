-- Terabithia: end-to-end encryption ("the lock"). See docs/ENCRYPTION.md.
-- Run once in the Supabase SQL editor after 0004_onboarding.sql.

-- One live vault per user: salts + wrapped keys only (useless without the phrase or recovery key).
create table public.vaults (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  version int not null default 1 check (version = 1),
  kdf jsonb not null,
  wrapped_pass text not null,
  recovery_salt text not null,
  wrapped_recovery text not null,
  key_check text not null,
  -- set once every existing plaintext value has been encrypted
  sealed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create unique index vaults_one_live_per_user on public.vaults (user_id) where deleted_at is null;

alter table public.vaults enable row level security;
-- No delete policy on purpose: losing this row means losing everything, so it can only be soft-deleted.
create policy "read own vault" on public.vaults for select to authenticated using (user_id = auth.uid());
create policy "create own vault" on public.vaults for insert to authenticated with check (user_id = auth.uid());
create policy "update own vault" on public.vaults for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create trigger vaults_updated_at before update on public.vaults
  for each row execute function public.set_updated_at();

-- Keep an explicitly changed updated_at (the one-time sealing sends the original time + 1 ms,
-- so "last touched" dates don't all jump to today). Normal edits don't send it and get now().
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  if new.updated_at is not distinct from old.updated_at then
    new.updated_at = now();
  end if;
  return new;
end $$;
