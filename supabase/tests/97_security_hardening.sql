-- Security audit fixes: private profile data, avatar listing, plausible runs, medal checks.

insert into auth.users (id) values
  ('aaaaaaaa-0000-0000-0000-000000000001'),
  ('bbbbbbbb-0000-0000-0000-000000000002');

-- 1. Personal data is no longer on the public profile and only the owner reads it.
select pg_temp.check(
  not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'profiles'
       and column_name in ('weight_kg', 'height_cm', 'birth_date', 'sex', 'main_goal', 'health_consent_at')),
  'profiles has no personal columns left');
select pg_temp.check(
  (select count(*) from public.profile_private) = 2,
  'new users get a private row');

update public.profile_private set weight_kg = 70, birth_date = '1990-01-01', sex = 'female',
  health_consent_at = now() where id = 'aaaaaaaa-0000-0000-0000-000000000001';

set role authenticated;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.check(
  (select count(*) from public.profile_private) = 1,
  'another user sees only their own private row');
select pg_temp.check(
  exists (select 1 from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  'public profile (name, photo) stays visible to others');
update public.profile_private set weight_kg = 99 where id = 'aaaaaaaa-0000-0000-0000-000000000001';
reset role;
select pg_temp.check(
  (select weight_kg from public.profile_private where id = 'aaaaaaaa-0000-0000-0000-000000000001') = 70,
  'another user cannot change someone else''s private data');
set role authenticated;

select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
update public.profile_private set weight_kg = 68 where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select pg_temp.check(
  (select weight_kg from public.profile_private where id = 'aaaaaaaa-0000-0000-0000-000000000001') = 68,
  'the owner reads and edits their private data');
select pg_temp.expect_error(
  $$update public.profile_private set id = 'bbbbbbbb-0000-0000-0000-000000000002'
     where id = 'aaaaaaaa-0000-0000-0000-000000000001'$$, '42501');
select pg_temp.check(true, 'the private row cannot be moved to another user');

-- 2. Avatars: the owner can list (and so delete) their own files only.
reset role;
insert into storage.objects (bucket_id, name) values
  ('avatars', 'aaaaaaaa-0000-0000-0000-000000000001/1.jpg'),
  ('avatars', 'bbbbbbbb-0000-0000-0000-000000000002/1.jpg');
set role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.check(
  (select count(*) from storage.objects where bucket_id = 'avatars') = 1,
  'owner lists only their own avatar folder');
delete from storage.objects where bucket_id = 'avatars';
reset role;
select pg_temp.check(
  (select count(*) from storage.objects where bucket_id = 'avatars') = 1,
  'owner deletes only their own avatar');

-- 3. Implausible runs are stored but left out of group rankings.
insert into public.runs (id, client_id, user_id, started_at, ended_at, elapsed_time_s, moving_time_s,
                         distance_m, visibility) values
  ('33333333-0000-0000-0000-000000000001', gen_random_uuid(), 'aaaaaaaa-0000-0000-0000-000000000001',
   now() - interval '2 hours', now() - interval '1 hour', 3600, 3000, 10000, 'public'),
  ('33333333-0000-0000-0000-000000000002', gen_random_uuid(), 'aaaaaaaa-0000-0000-0000-000000000001',
   now() - interval '3 hours', now() - interval '2 hours', 3600, 3600, 90000, 'public'),
  ('33333333-0000-0000-0000-000000000003', gen_random_uuid(), 'aaaaaaaa-0000-0000-0000-000000000001',
   now() - interval '4 hours', now() - interval '3 hours', 3600, 1, 150, 'public');
select pg_temp.check(
  (select array_agg(is_plausible order by id) from public.runs)
    = array[true, false, true],
  '10 km in 50 min is plausible, 90 km in 1 h is not, short runs are exempt');

set role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select public.create_group('Turma');
select pg_temp.check(
  ((public.group_leaderboard(
     (select id from public.groups limit 1), now() - interval '1 day')) -> 0 ->> 'distance_m')::numeric
    = 10150,
  'the group ranking ignores the implausible run');

-- 4. Medals need runs that back them up.
insert into public.user_achievements (user_id, achievement_id) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'first_10k');
select pg_temp.check(true, 'a 10 km run unlocks first_10k');
select pg_temp.expect_error(
  $$insert into public.user_achievements (user_id, achievement_id)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'half_marathon')$$, '23514');
select pg_temp.check(true, 'an implausible run does not unlock the half marathon');
select pg_temp.expect_error(
  $$insert into public.user_achievements (user_id, achievement_id)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'runs_10')$$, '23514');
select pg_temp.check(true, 'runs_10 needs ten runs');
