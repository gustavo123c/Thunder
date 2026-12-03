-- Training plans: own rows only, one per user, only `completed` is editable.

insert into auth.users (id) values
  ('aaaaaaaa-0000-0000-0000-000000000001'),
  ('bbbbbbbb-0000-0000-0000-000000000002');

set role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');

insert into public.training_plans (user_id, goal, level, weeks, sessions_per_week, start_date, plan)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'complete_10k', 'intermediate', 8, 3,
        '2026-12-07', '{"weeks": []}');
select pg_temp.check(true, 'user creates a plan');

select pg_temp.expect_error(
  $$insert into public.training_plans (user_id, goal, level, weeks, sessions_per_week, start_date, plan)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'complete_5k', 'beginner', 6, 2, '2026-12-07', '{}')$$,
  '23505');
select pg_temp.check(true, 'one plan per user');

update public.training_plans set completed = array['1-1', '1-2'];
select pg_temp.check(
  (select cardinality(completed) from public.training_plans) = 2, 'owner marks sessions as done');
select pg_temp.expect_error($$update public.training_plans set weeks = 12$$, '42501');
select pg_temp.check(true, 'the plan itself cannot be edited, only replaced');
select pg_temp.expect_error(
  $$insert into public.training_plans (user_id, goal, level, weeks, sessions_per_week, start_date, plan)
    values ('bbbbbbbb-0000-0000-0000-000000000002', 'complete_5k', 'beginner', 6, 2, '2026-12-07', '{}')$$,
  '42501');
select pg_temp.check(true, 'cannot create a plan for someone else');

select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.check((select count(*) from public.training_plans) = 0, 'plans are private');
delete from public.training_plans;
reset role;
select pg_temp.check((select count(*) from public.training_plans) = 1, 'others cannot delete it');
set role authenticated;

select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
delete from public.training_plans;
select pg_temp.check((select count(*) from public.training_plans) = 0, 'owner deletes the plan');
