-- Terabithia: plain mode (switch off the game layer on heavy days)
-- Run once in the Supabase SQL editor after 0002_profile.sql.
alter table public.profiles add column plain_mode boolean not null default false;
