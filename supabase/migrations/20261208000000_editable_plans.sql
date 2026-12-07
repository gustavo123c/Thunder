-- -----------------------------------------------------------------------------
-- Editable plans and saved workouts.
--
-- * Half marathon as a goal (profile and plans).
-- * training_plans: several plans per user, one active (partial unique index); a name;
--   the plan JSON is editable by its owner and `original_plan` keeps the version the app
--   generated, for "Restaurar plano original". Plans built from scratch have no original.
-- * saved_workouts: workouts the runner built or saved (favorites), in the same JSON
--   shape as a plan session's steps (src/domain/training/workout-model.ts).
-- Idempotent: safe to paste again into the SQL editor.
-- -----------------------------------------------------------------------------

alter type public.runner_goal add value if not exists 'complete_half';

-- training_plans ---------------------------------------------------------------

alter table public.training_plans
  add column if not exists name text,
  add column if not exists original_plan jsonb,
  add column if not exists is_active boolean not null default true,
  add column if not exists updated_at timestamptz not null default now();

-- Several plans per user; only one active at a time.
alter table public.training_plans drop constraint if exists training_plans_user_id_key;
create unique index if not exists training_plans_one_active_idx
  on public.training_plans (user_id) where is_active;
create index if not exists training_plans_user_idx
  on public.training_plans (user_id, created_at desc);

alter table public.training_plans drop constraint if exists training_plans_name_check;
alter table public.training_plans add constraint training_plans_name_check
  check (name is null or char_length(name) between 1 and 60);

-- Plans built by hand go from 1 to 24 weeks, with 0 to 7 sessions a week.
alter table public.training_plans drop constraint if exists training_plans_weeks_check;
alter table public.training_plans add constraint training_plans_weeks_check
  check (weeks between 1 and 24);
alter table public.training_plans drop constraint if exists training_plans_sessions_per_week_check;
alter table public.training_plans add constraint training_plans_sessions_per_week_check
  check (sessions_per_week between 0 and 7);
alter table public.training_plans drop constraint if exists training_plans_completed_check;
alter table public.training_plans add constraint training_plans_completed_check
  check (cardinality(completed) <= 400);

-- Keep the JSON documents bounded (a 24-week plan with steps is far below this).
alter table public.training_plans drop constraint if exists training_plans_plan_size_check;
alter table public.training_plans add constraint training_plans_plan_size_check
  check (
    octet_length(plan::text) <= 400000
    and (original_plan is null or octet_length(original_plan::text) <= 400000)
  );

-- Revoking the table privilege also drops the old column grants; grant them again.
revoke insert, update on public.training_plans from authenticated;
grant insert (id, user_id, goal, level, weeks, sessions_per_week, start_date, plan, name,
              original_plan, is_active)
  on public.training_plans to authenticated;
grant update (completed, plan, name, start_date, is_active, updated_at)
  on public.training_plans to authenticated;

-- Makes one of the caller's plans the active one (and the others inactive).
create or replace function public.activate_training_plan(p_plan_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.training_plans
     where id = p_plan_id and user_id = (select auth.uid())
  ) then
    raise exception 'plan not found' using errcode = 'P0002';
  end if;
  update public.training_plans
     set is_active = false, updated_at = now()
   where user_id = (select auth.uid()) and is_active and id <> p_plan_id;
  update public.training_plans
     set is_active = true, updated_at = now()
   where id = p_plan_id and not is_active;
end;
$$;

revoke all on function public.activate_training_plan(uuid) from public, anon;
grant execute on function public.activate_training_plan(uuid) to authenticated;

-- saved_workouts -------------------------------------------------------------------

create table if not exists public.saved_workouts (
  id          uuid primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 60),
  workout     jsonb not null check (octet_length(workout::text) <= 100000),
  favorite    boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists saved_workouts_user_idx
  on public.saved_workouts (user_id, updated_at desc);

alter table public.saved_workouts enable row level security;

drop policy if exists saved_workouts_select_own on public.saved_workouts;
create policy saved_workouts_select_own on public.saved_workouts
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists saved_workouts_insert_own on public.saved_workouts;
create policy saved_workouts_insert_own on public.saved_workouts
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists saved_workouts_update_own on public.saved_workouts;
create policy saved_workouts_update_own on public.saved_workouts
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists saved_workouts_delete_own on public.saved_workouts;
create policy saved_workouts_delete_own on public.saved_workouts
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.saved_workouts from anon, authenticated;
grant select, delete on public.saved_workouts to authenticated;
grant insert (id, user_id, title, workout, favorite) on public.saved_workouts to authenticated;
grant update (title, workout, favorite, updated_at) on public.saved_workouts to authenticated;
