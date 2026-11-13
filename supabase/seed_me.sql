-- Run ONCE in the Supabase SQL editor after you've logged in to Terabithia for the first time.
-- Replace the email below with the one you log in with.

do $$
declare
  uid uuid;
  ch uuid;
  letter uuid;
begin
  select id into uid from auth.users where email = 'REPLACE_WITH_YOUR_EMAIL';
  if uid is null then
    raise exception 'No user with that email. Log in to Terabithia once first.';
  end if;

  insert into public.chapters (user_id, title, start_date)
  values (uid, 'Chapter 1: Starting out', '2026-11-01')
  returning id into ch;

  insert into public.anchors (user_id, name, emoji, cadence, source, why) values
    (uid, 'Reading', '📖', 'daily', 'therapist', null),
    (uid, 'Cooking', '🍳', 'daily', 'therapist', null),
    (uid, 'Gym / Movement', '🏋️', 'daily', 'therapist', null);

  insert into public.entries (user_id, chapter_id, type, title, to_whom, body)
  values (uid, ch, 'letter', 'Letter to my younger self', 'Younger me', '')
  returning id into letter;

  insert into public.homework (user_id, title, instructions, entry_id)
  values (uid, 'Write a letter to your younger self', 'From session, Nov 2026.', letter);

  insert into public.entries (user_id, chapter_id, type, title, body)
  values (uid, ch, 'reflection', 'Why I started', '');
end $$;
