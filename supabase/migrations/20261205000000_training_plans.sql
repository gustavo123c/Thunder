-- -----------------------------------------------------------------------------
-- training_plans: the multi-week plan towards the profile goal (one per user).
-- `plan` is the TrainingPlan JSON from src/domain/training/training-plan.ts (which
-- session on which day); the workout itself is generated on the day. `completed`
-- holds the keys ("week-session") of the sessions already run.
-- -----------------------------------------------------------------------------
create table if not exists public.training_plans (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null unique references public.profiles (id) on delete cascade,
  goal               public.runner_goal not null,
  level              text not null check (level in ('beginner', 'intermediate', 'advanced')),
  weeks              smallint not null check (weeks in (6, 8, 12)),
  sessions_per_week  smallint not null check (sessions_per_week between 2 and 5),
  start_date         date not null,
  plan               jsonb not null,
  completed          text[] not null default '{}' check (cardinality(completed) <= 120),
  created_at         timestamptz not null default now()
);

alter table public.training_plans enable row level security;

drop policy if exists training_plans_select_own on public.training_plans;
create policy training_plans_select_own on public.training_plans
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists training_plans_insert_own on public.training_plans;
create policy training_plans_insert_own on public.training_plans
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists training_plans_update_own on public.training_plans;
create policy training_plans_update_own on public.training_plans
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists training_plans_delete_own on public.training_plans;
create policy training_plans_delete_own on public.training_plans
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.training_plans from anon, authenticated;
grant select, delete on public.training_plans to authenticated;
grant insert (user_id, goal, level, weeks, sessions_per_week, start_date, plan)
  on public.training_plans to authenticated;
grant update (completed) on public.training_plans to authenticated;
