-- Terabithia: first-visit flag (Pip's welcome walk) + last visit (welcome back).
-- Run once in the Supabase SQL editor after 0003_plain_mode.sql.

-- null = hasn't finished or skipped the welcome walk yet (a new user).
alter table public.profiles add column onboarded_at timestamptz;
-- Last IST date the world was opened; powers the gentle "welcome back".
alter table public.profiles add column last_seen_on date;

-- Everyone who already has an account is treated as settled in, so nobody gets
-- an unexpected tour. Creates a profile row for invited users who never saved one.
insert into public.profiles (user_id, onboarded_at)
select id, now() from auth.users
on conflict (user_id) do update
  set onboarded_at = coalesce(public.profiles.onboarded_at, excluded.onboarded_at);
