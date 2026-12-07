-- Training plans: own rows only, several per user with one active, editable by the owner.

insert into auth.users (id) values
  ('aaaaaaaa-0000-0000-0000-000000000001'),
  ('bbbbbbbb-0000-0000-0000-000000000002');

set role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');

insert into public.training_plans
  (id, user_id, goal, level, weeks, sessions_per_week, start_date, plan, original_plan, name)
values ('11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001',
        'complete_10k', 'intermediate', 8, 3, '2026-12-07', '{"weeks": []}',
        '{"weeks": []}', 'Rumo aos 10 km');
select pg_temp.check(true, 'user creates a plan with its original version');

select pg_temp.expect_error(
  $$insert into public.training_plans (user_id, goal, level, weeks, sessions_per_week, start_date, plan)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'complete_5k', 'beginner', 6, 2, '2026-12-07', '{}')$$,
  '23505');
select pg_temp.check(true, 'only one active plan per user');

insert into public.training_plans
  (id, user_id, goal, level, weeks, sessions_per_week, start_date, plan, name, is_active)
values ('22222222-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001',
        'complete_half', 'beginner', 16, 4, '2027-01-04', '{"weeks": []}', 'Meia', false);
select pg_temp.check(
  (select count(*) from public.training_plans) = 2, 'a second, inactive plan (half marathon)');

select public.activate_training_plan('22222222-0000-0000-0000-000000000002');
select pg_temp.check(
  (select array_agg(name order by name) from public.training_plans where is_active) = array['Meia'],
  'activating a plan deactivates the other');

update public.training_plans set completed = array['1-1', '1-2'], plan = '{"weeks": [1]}',
       name = 'Meia maratona', start_date = '2027-01-11'
 where id = '22222222-0000-0000-0000-000000000002';
select pg_temp.check(
  (select cardinality(completed) from public.training_plans where is_active) = 2,
  'owner edits the plan and marks sessions as done');
select pg_temp.expect_error($$update public.training_plans set original_plan = '{}'$$, '42501');
select pg_temp.check(true, 'the original version cannot be changed');
select pg_temp.expect_error($$update public.training_plans set user_id = 'bbbbbbbb-0000-0000-0000-000000000002'$$, '42501');
select pg_temp.check(true, 'a plan cannot be given to someone else');
select pg_temp.expect_error($$update public.training_plans set weeks = 30$$, '42501');
select pg_temp.check(true, 'the plan size is fixed at creation');
select pg_temp.expect_error($$update public.training_plans set name = ''$$, '23514');
select pg_temp.check(true, 'plan names cannot be empty');

select pg_temp.expect_error(
  $$insert into public.training_plans (user_id, goal, level, weeks, sessions_per_week, start_date, plan)
    values ('bbbbbbbb-0000-0000-0000-000000000002', 'complete_5k', 'beginner', 6, 2, '2026-12-07', '{}')$$,
  '42501');
select pg_temp.check(true, 'cannot create a plan for someone else');

select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.check((select count(*) from public.training_plans) = 0, 'plans are private');
select pg_temp.expect_error(
  $$select public.activate_training_plan('11111111-0000-0000-0000-000000000001')$$, 'P0002');
select pg_temp.check(true, 'cannot activate someone else''s plan');
delete from public.training_plans;
update public.training_plans set name = 'x';
reset role;
select pg_temp.check(
  (select count(*) from public.training_plans where name like 'x%') = 0
    and (select count(*) from public.training_plans) = 2,
  'others cannot edit or delete them');
set role authenticated;

select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
delete from public.training_plans where id = '11111111-0000-0000-0000-000000000001';
select pg_temp.check((select count(*) from public.training_plans) = 1, 'owner deletes a plan');

-- Saved workouts -------------------------------------------------------------------

insert into public.saved_workouts (id, user_id, title, workout)
values ('33333333-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001',
        '6x 400 m', '{"nodes": []}');
update public.saved_workouts set favorite = true, title = 'Tiros', updated_at = now();
select pg_temp.check(
  (select favorite from public.saved_workouts) is true, 'owner saves and favorites a workout');
select pg_temp.expect_error(
  $$insert into public.saved_workouts (id, user_id, title, workout)
    values (gen_random_uuid(), 'aaaaaaaa-0000-0000-0000-000000000001', '', '{}')$$, '23514');
select pg_temp.check(true, 'workouts need a title');
select pg_temp.expect_error(
  $$insert into public.saved_workouts (id, user_id, title, workout)
    values (gen_random_uuid(), 'bbbbbbbb-0000-0000-0000-000000000002', 'x', '{}')$$, '42501');
select pg_temp.check(true, 'cannot save a workout for someone else');
select pg_temp.expect_error(
  $$update public.saved_workouts set user_id = 'bbbbbbbb-0000-0000-0000-000000000002'$$, '42501');
select pg_temp.check(true, 'a workout cannot be given to someone else');

select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.check((select count(*) from public.saved_workouts) = 0, 'saved workouts are private');

select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
delete from public.saved_workouts;
select pg_temp.check((select count(*) from public.saved_workouts) = 0, 'owner deletes a workout');
