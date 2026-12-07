-- Advisor fixes: RLS helpers live in the unexposed `private` schema, policies use
-- (select auth.uid()), and every single-column foreign key has an index.
--
-- Ana and Bia share a group (no follows). Dani follows Bia. Caio is a stranger.
-- Bia has a public, a followers-only and a private run.

insert into auth.users (id, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '{"full_name":"Ana"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', '{"full_name":"Bia"}'),
  ('cccccccc-0000-0000-0000-000000000003', '{"full_name":"Caio"}'),
  ('dddddddd-0000-0000-0000-000000000004', '{"full_name":"Dani"}');

insert into public.follows values
  ('dddddddd-0000-0000-0000-000000000004', 'bbbbbbbb-0000-0000-0000-000000000002');

insert into public.runs (id, client_id, user_id, title, started_at, ended_at, elapsed_time_s,
                         moving_time_s, distance_m, visibility) values
  ('99999999-0000-0000-0000-000000000001', gen_random_uuid(), 'bbbbbbbb-0000-0000-0000-000000000002',
   'pub', now() - interval '1 day', now() - interval '1 day' + interval '30 min', 1800, 1800, 5000, 'public'),
  ('99999999-0000-0000-0000-000000000002', gen_random_uuid(), 'bbbbbbbb-0000-0000-0000-000000000002',
   'fol', now() - interval '2 days', now() - interval '2 days' + interval '30 min', 1800, 1800, 3000, 'followers'),
  ('99999999-0000-0000-0000-000000000003', gen_random_uuid(), 'bbbbbbbb-0000-0000-0000-000000000002',
   'priv', now() - interval '3 days', now() - interval '3 days' + interval '30 min', 1800, 1800, 8000, 'private');

-- ---------------------------------------------------------------- catalog

select pg_temp.check(
  not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('can_view_run', 'can_view_run_row', 'is_group_member',
                         'owns_group', 'owns_run', 'shares_group_with')),
  'RLS helpers are no longer in the exposed public schema');
select pg_temp.check(
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' and p.prosecdef
      and p.proname in ('can_view_run', 'can_view_run_row', 'is_group_member',
                        'owns_group', 'owns_run', 'shares_group_with')) = 6,
  'the six helpers live in private as SECURITY DEFINER');
select pg_temp.check(
  exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname = 'join_group')
  and exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'public' and p.proname = 'delete_my_account'),
  'join_group and delete_my_account stay in public');
select pg_temp.check(
  has_schema_privilege('authenticated', 'private', 'usage')
  and not has_schema_privilege('anon', 'private', 'usage'),
  'only authenticated can use the private schema');
select pg_temp.check(
  has_function_privilege('authenticated', 'private.can_view_run(uuid)', 'execute')
  and not has_function_privilege('anon', 'private.can_view_run(uuid)', 'execute')
  and not has_function_privilege('anon', 'private.owns_run(uuid)', 'execute'),
  'helpers are executable by authenticated, not anon');
select pg_temp.check(
  not exists (
    select 1 from pg_policies
     where schemaname in ('public', 'storage')
       and (coalesce(qual, '') || ' ' || coalesce(with_check, '')) ~ '(public\.)?(can_view_run|is_group_member|owns_group|owns_run|shares_group_with)'
       and (coalesce(qual, '') || ' ' || coalesce(with_check, '')) !~ 'private\.'),
  'no policy calls a helper outside private');
select pg_temp.check(
  not exists (
    select 1 from pg_policies
     where schemaname in ('public', 'storage')
       and regexp_count(coalesce(qual, '') || ' ' || coalesce(with_check, ''), 'auth\.uid\(\)')
         > regexp_count(coalesce(qual, '') || ' ' || coalesce(with_check, ''), 'SELECT auth\.uid\(\)')),
  'every policy evaluates auth.uid() once per statement');
select pg_temp.check(
  not exists (
    select 1 from pg_constraint c
     where c.contype = 'f' and c.connamespace = 'public'::regnamespace
       and array_length(c.conkey, 1) = 1
       and not exists (
         select 1 from pg_index i
          where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1])),
  'every single-column foreign key has an index');

-- ---------------------------------------------------------------- group + media setup

set role authenticated;

select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
create temp table ids as select public.create_group('Corre Galera') as group_id;
grant select on ids to authenticated;
create temp table codes as select invite_code from public.groups where id = (select group_id from ids);
grant select on codes to authenticated;

select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.check(public.join_group((select invite_code from codes)) is not null, 'Bia joins with the code');
insert into public.run_points (run_id, seq, recorded_at, location) values
  ('99999999-0000-0000-0000-000000000002', 0, now(), 'SRID=4326;POINT(0 0)');
select pg_temp.check(true, 'owners add points to their own run (owns_run)');
insert into storage.objects (bucket_id, name) values
  ('workout-media', 'bbbbbbbb-0000-0000-0000-000000000002/99999999-0000-0000-0000-000000000002/a.jpg');
select pg_temp.check(true, 'owners upload media for their own run (storage owns_run)');

-- ---------------------------------------------------------------- visibility

-- Ana: shares a group with Bia, does not follow her.
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.check(
  (select string_agg(title, ',' order by title) from public.runs
    where user_id = 'bbbbbbbb-0000-0000-0000-000000000002') = 'fol,pub',
  'a group mate sees public and followers-only runs (shares_group_with)');
select pg_temp.check(
  (select count(*) from public.run_points where run_id = '99999999-0000-0000-0000-000000000002') = 1,
  'a group mate sees the route of a followers-only run (can_view_run)');
select pg_temp.check(
  (select count(*) from storage.objects where bucket_id = 'workout-media') = 1,
  'a group mate sees the media of a followers-only run (storage can_view_run)');
insert into public.kudos (run_id, user_id)
  values ('99999999-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001');
insert into public.comments (run_id, user_id, body)
  values ('99999999-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'boa');
select pg_temp.check(
  (select count(*) from public.comments) = 1 and (select count(*) from public.kudos) = 1,
  'a group mate can give kudos and comment');
select pg_temp.expect_error(
  $$insert into public.run_points (run_id, seq, recorded_at, location) values
    ('99999999-0000-0000-0000-000000000002', 1, now(), 'SRID=4326;POINT(0 0)')$$, '42501');
select pg_temp.check(true, 'nobody adds points to someone else''s run');
select pg_temp.check(
  (select count(*) from public.groups) = 1 and (select count(*) from public.group_members) = 2,
  'members see the group and its members (is_group_member)');
select pg_temp.check(
  jsonb_array_length(public.list_my_groups()) = 1,
  'list_my_groups returns the group');
select pg_temp.check(
  (select string_agg(item ->> 'title', ',' order by item ->> 'title')
     from jsonb_array_elements(public.get_group_feed((select group_id from ids))) item
    where item -> 'author' ->> 'id' = 'bbbbbbbb-0000-0000-0000-000000000002') = 'fol,pub',
  'the group feed shows a member''s non-private runs');
select pg_temp.check(
  jsonb_array_length(public.group_leaderboard((select group_id from ids), now() - interval '7 days')) = 2,
  'the leaderboard lists both members');

-- Dani: follows Bia, no group.
select pg_temp.as_user('dddddddd-0000-0000-0000-000000000004');
select pg_temp.check(
  (select string_agg(title, ',' order by title) from public.runs) = 'fol,pub',
  'a follower sees public and followers-only runs');
select pg_temp.check(
  (select count(*) from public.groups) = 0 and public.list_my_groups() = '[]'::jsonb,
  'non-members do not see the group');

-- Caio: stranger.
select pg_temp.as_user('cccccccc-0000-0000-0000-000000000003');
select pg_temp.check(
  (select string_agg(title, ',' order by title) from public.runs) = 'pub',
  'a stranger sees only public runs');
select pg_temp.check(
  (select count(*) from public.run_points) = 0
  and (select count(*) from storage.objects) = 0
  and (select count(*) from public.comments) = 0
  and (select count(*) from public.kudos) = 0,
  'a stranger sees nothing attached to a followers-only run');
select pg_temp.expect_error(
  $$insert into public.kudos (run_id, user_id) values
    ('99999999-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000003')$$, '42501');
select pg_temp.check(true, 'a stranger cannot give kudos on a followers-only run');
select pg_temp.check(
  public.get_group_feed((select group_id from ids)) = '[]'::jsonb
  and public.group_leaderboard((select group_id from ids), now() - interval '7 days') = '[]'::jsonb,
  'outsiders get an empty group feed and ranking');
select pg_temp.check(
  private.can_view_run('99999999-0000-0000-0000-000000000001')
  and not private.can_view_run('99999999-0000-0000-0000-000000000002')
  and not private.owns_run('99999999-0000-0000-0000-000000000001'),
  'helpers answer only for the caller');
reset role;

-- anon cannot reach the private schema at all.
set role anon;
select pg_temp.expect_error($$select private.owns_run('99999999-0000-0000-0000-000000000001')$$, '42501');
reset role;
select pg_temp.check(true, 'anon cannot call private helpers');

-- ---------------------------------------------------------------- owner removes a member

set role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
delete from public.group_members
 where group_id = (select group_id from ids) and user_id = 'bbbbbbbb-0000-0000-0000-000000000002';
select pg_temp.check(
  (select count(*) from public.group_members) = 1,
  'the owner removes a member (owns_group)');
select pg_temp.check(
  (select count(*) from public.runs where user_id = 'bbbbbbbb-0000-0000-0000-000000000002') = 1,
  'after leaving the group the former mate sees only the public run');
reset role;

-- ---------------------------------------------------------------- health policies

update public.profile_private set health_consent_at = now()
 where id in ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002');
set role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.expect_error(
  $$insert into public.health_anamnese (user_id) values ('bbbbbbbb-0000-0000-0000-000000000002')$$, '42501');
select pg_temp.check(true, 'nobody writes someone else''s anamnese');
reset role;
