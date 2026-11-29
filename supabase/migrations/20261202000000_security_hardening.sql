-- =============================================================================
-- Security hardening (audit 2026-11-29). Idempotent: safe to run again.
-- 1. Personal profile data moves to profile_private (owner only).
-- 2. Owners can list their own avatar folder (needed to delete old avatars).
-- 3. Implausible runs are flagged and left out of group rankings.
-- 4. Medals are only accepted when the user's runs back them up.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. profile_private: body data, birth date, goal and health consent. Every
--    signed-in user can read `profiles` (name, @username, photo); this table is
--    readable only by its owner.
-- -----------------------------------------------------------------------------
create table if not exists public.profile_private (
  id                 uuid primary key references public.profiles (id) on delete cascade,
  weight_kg          numeric(5, 2) check (weight_kg between 20 and 300),
  height_cm          smallint check (height_cm between 100 and 250),
  birth_date         date check (birth_date > date '1900-01-01'),
  sex                text check (sex in ('male', 'female')),
  main_goal          public.runner_goal,
  health_consent_at  timestamptz,
  updated_at         timestamptz not null default now()
);

drop trigger if exists profile_private_set_updated_at on public.profile_private;
create trigger profile_private_set_updated_at
  before update on public.profile_private
  for each row execute function public.set_updated_at();

alter table public.profile_private enable row level security;

drop policy if exists profile_private_select_own on public.profile_private;
create policy profile_private_select_own on public.profile_private
  for select to authenticated using (id = (select auth.uid()));
drop policy if exists profile_private_insert_own on public.profile_private;
create policy profile_private_insert_own on public.profile_private
  for insert to authenticated with check (id = (select auth.uid()));
drop policy if exists profile_private_update_own on public.profile_private;
create policy profile_private_update_own on public.profile_private
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

grant select on public.profile_private to authenticated;
grant insert (id, weight_kg, height_cm, birth_date, sex, main_goal, health_consent_at)
  on public.profile_private to authenticated;
grant update (weight_kg, height_cm, birth_date, sex, main_goal, health_consent_at)
  on public.profile_private to authenticated;

-- Move the data out of profiles (each column only while it still exists there).
do $$
declare
  col text;
begin
  insert into public.profile_private (id)
  select id from public.profiles
  on conflict (id) do nothing;

  foreach col in array array['weight_kg', 'height_cm', 'birth_date', 'sex', 'main_goal', 'health_consent_at']
  loop
    if exists (
      select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'profiles' and column_name = col
    ) then
      execute format(
        'update public.profile_private pp set %1$I = p.%1$I from public.profiles p
          where p.id = pp.id and p.%1$I is not null and pp.%1$I is null', col);
      execute format('alter table public.profiles drop column %I', col);
    end if;
  end loop;
end;
$$;

-- New users get both rows.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data ->> 'full_name');
  insert into public.profile_private (id) values (new.id);
  return new;
end;
$$;

-- The consent now lives in profile_private.
create or replace function public.revoke_health_consent()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  delete from public.pain_logs where user_id = uid;
  delete from public.health_anamnese where user_id = uid;
  delete from public.run_feedback where user_id = uid;
  update public.generated_workouts
    set feedback = null, feedback_at = null, request = request - 'pains' - 'discomfortRegions'
    where user_id = uid;
  update public.profile_private set health_consent_at = null where id = uid;
end;
$$;

revoke execute on function public.revoke_health_consent() from public, anon;
grant execute on function public.revoke_health_consent() to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Avatars: the bucket is public (photos load by URL), but listing a folder
--    needs a SELECT policy. Without it the app could not find old avatars to
--    delete when the photo changes or the account is deleted.
-- -----------------------------------------------------------------------------
drop policy if exists avatars_select_own on storage.objects;
create policy avatars_select_own on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- -----------------------------------------------------------------------------
-- 3. Plausible runs: at most 300 km and no faster than 2'00"/km (0.12 s per meter).
--    Short runs (< 200 m) are exempt from the pace rule (GPS noise). Uploads are
--    never refused (a car ride left recording would get stuck on the phone); the
--    run just doesn't count in group rankings or medals.
-- -----------------------------------------------------------------------------
alter table public.runs
  add column if not exists is_plausible boolean
  generated always as (
    distance_m <= 300000 and (distance_m < 200 or moving_time_s >= distance_m * 0.12)
  ) stored;

create or replace function public.group_leaderboard(p_group_id uuid, p_since timestamptz)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(jsonb_agg(row_json order by distance_m desc, runs desc, name), '[]')
    from (
      select p.full_name as name,
             coalesce(sum(r.distance_m), 0) as distance_m,
             count(r.id) as runs,
             jsonb_build_object(
               'author', public.author_json(p),
               'distance_m', coalesce(sum(r.distance_m), 0),
               'runs', count(r.id),
               'moving_time_s', coalesce(sum(r.moving_time_s), 0)) as row_json
        from public.group_members m
        join public.profiles p on p.id = m.user_id
        left join public.runs r
          on r.user_id = m.user_id
         and r.started_at >= p_since
         and r.visibility <> 'private'
         and r.is_plausible
       where m.group_id = p_group_id
         and public.is_group_member(p_group_id)
       group by p.id, p.full_name
    ) ranking;
$$;

-- -----------------------------------------------------------------------------
-- 4. Medals: the app computes them, the database checks they are possible with
--    the user's plausible runs. Streak and calendar medals depend on the phone's
--    time zone, so for those only the minimum number of runs is checked.
-- -----------------------------------------------------------------------------
create or replace function public.check_achievement()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  n_runs integer;
  total_m numeric;
  longest_m numeric;
  ok boolean;
begin
  select count(*), coalesce(sum(distance_m), 0), coalesce(max(distance_m), 0)
    into n_runs, total_m, longest_m
    from public.runs
   where user_id = new.user_id and is_plausible and distance_m >= 10;

  ok := case new.achievement_id
    when 'first_run'     then n_runs >= 1
    when 'first_5k'      then longest_m >= 5000
    when 'first_10k'     then longest_m >= 10000
    when 'half_marathon' then longest_m >= 21097
    when 'days_7'        then n_runs >= 7
    when 'month_12'      then n_runs >= 12
    when 'streak_3'      then n_runs >= 3
    when 'streak_8'      then n_runs >= 8
    when 'runs_10'       then n_runs >= 10
    when 'km_50'         then total_m >= 50000
    when 'km_100'        then total_m >= 100000
    when 'km_250'        then total_m >= 250000
    else false
  end;

  if not ok then
    raise exception 'achievement % is not backed by the user''s runs', new.achievement_id
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists user_achievements_check on public.user_achievements;
create trigger user_achievements_check
  before insert on public.user_achievements
  for each row execute function public.check_achievement();
