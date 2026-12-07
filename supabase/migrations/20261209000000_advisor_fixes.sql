-- Fixes for the Supabase advisors (security + performance).
--
-- 1. RLS policies on run_feedback / health_anamnese evaluate auth.uid() once per
--    statement ((select auth.uid())) instead of once per row (auth_rls_initplan).
-- 2. Indexes on foreign keys that had none (unindexed_foreign_keys).
-- 3. The SECURITY DEFINER helpers used by RLS policies move to a `private` schema
--    that PostgREST does not expose, so they can no longer be called through
--    /rest/v1/rpc (authenticated_security_definer_function_executable). Policies,
--    storage policies and the group RPCs now call private.*; the public copies
--    are dropped once nothing depends on them.
--    join_group and delete_my_account stay in public: the app calls them.
--
-- Idempotent: the private helpers are created with `create or replace`, every
-- policy is dropped and recreated, and the public helpers are dropped with
-- `if exists`, so re-running this file (or the whole migration history) is safe.

-- ---------------------------------------------------------------- 1. auth.uid() per statement

drop policy if exists run_feedback_select_own on public.run_feedback;
create policy run_feedback_select_own on public.run_feedback
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists run_feedback_insert_own on public.run_feedback;
create policy run_feedback_insert_own on public.run_feedback
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists anamnese_select_own on public.health_anamnese;
create policy anamnese_select_own on public.health_anamnese
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists anamnese_insert_own on public.health_anamnese;
create policy anamnese_insert_own on public.health_anamnese
  for insert to authenticated with check (user_id = (select auth.uid()));

-- Same rule as before (an UPDATE policy without WITH CHECK reuses USING), now explicit.
drop policy if exists anamnese_update_own on public.health_anamnese;
create policy anamnese_update_own on public.health_anamnese
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists anamnese_delete_own on public.health_anamnese;
create policy anamnese_delete_own on public.health_anamnese
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------- 2. foreign key indexes

create index if not exists comments_user_id_idx on public.comments (user_id);
create index if not exists generated_workouts_run_id_idx on public.generated_workouts (run_id);
create index if not exists groups_owner_id_idx on public.groups (owner_id);
create index if not exists run_feedback_generated_workout_id_idx on public.run_feedback (generated_workout_id);
create index if not exists run_feedback_run_id_idx on public.run_feedback (run_id);
create index if not exists run_feedback_user_id_idx on public.run_feedback (user_id);
create index if not exists run_media_user_id_idx on public.run_media (user_id);
create index if not exists user_achievements_run_id_idx on public.user_achievements (run_id);

-- ---------------------------------------------------------------- 3. private helpers

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- SECURITY DEFINER so a policy on one table can look at another without going
-- through (and recursing into) that table's own RLS. Each one only answers a
-- yes/no question about the caller.

create or replace function private.shares_group_with(other_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members mine
      join public.group_members theirs on theirs.group_id = mine.group_id
     where mine.user_id = (select auth.uid()) and theirs.user_id = other_id);
$$;

create or replace function private.can_view_run_row(owner_id uuid, run_visibility public.run_visibility)
returns boolean language sql stable security definer set search_path = '' as $$
  select owner_id = (select auth.uid())
      or run_visibility = 'public'
      or (run_visibility = 'followers' and (
            exists (select 1 from public.follows f
                     where f.follower_id = (select auth.uid()) and f.following_id = owner_id)
            or private.shares_group_with(owner_id)));
$$;

create or replace function private.can_view_run(target_run_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.runs r
     where r.id = target_run_id and private.can_view_run_row(r.user_id, r.visibility));
$$;

create or replace function private.owns_run(target_run_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.runs r where r.id = target_run_id and r.user_id = (select auth.uid()));
$$;

create or replace function private.is_group_member(target_group_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members m
     where m.group_id = target_group_id and m.user_id = (select auth.uid()));
$$;

create or replace function private.owns_group(target_group_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.groups g where g.id = target_group_id and g.owner_id = (select auth.uid()));
$$;

revoke all on function private.shares_group_with(uuid) from public, anon;
revoke all on function private.can_view_run_row(uuid, public.run_visibility) from public, anon;
revoke all on function private.can_view_run(uuid) from public, anon;
revoke all on function private.owns_run(uuid) from public, anon;
revoke all on function private.is_group_member(uuid) from public, anon;
revoke all on function private.owns_group(uuid) from public, anon;
grant execute on function private.shares_group_with(uuid) to authenticated;
grant execute on function private.can_view_run_row(uuid, public.run_visibility) to authenticated;
grant execute on function private.can_view_run(uuid) to authenticated;
grant execute on function private.owns_run(uuid) to authenticated;
grant execute on function private.is_group_member(uuid) to authenticated;
grant execute on function private.owns_group(uuid) to authenticated;

-- ---------------------------------------------------------------- policies → private.*

drop policy if exists runs_select_visible on public.runs;
create policy runs_select_visible on public.runs
  for select to authenticated using (private.can_view_run_row(user_id, visibility));

drop policy if exists run_points_select on public.run_points;
create policy run_points_select on public.run_points
  for select to authenticated using (private.can_view_run(run_id));
drop policy if exists run_points_insert_own on public.run_points;
create policy run_points_insert_own on public.run_points
  for insert to authenticated with check (private.owns_run(run_id));

drop policy if exists run_splits_select on public.run_splits;
create policy run_splits_select on public.run_splits
  for select to authenticated using (private.can_view_run(run_id));
drop policy if exists run_splits_insert_own on public.run_splits;
create policy run_splits_insert_own on public.run_splits
  for insert to authenticated with check (private.owns_run(run_id));

drop policy if exists kudos_select on public.kudos;
create policy kudos_select on public.kudos
  for select to authenticated using (private.can_view_run(run_id));
drop policy if exists kudos_insert_own on public.kudos;
create policy kudos_insert_own on public.kudos
  for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_view_run(run_id));

drop policy if exists comments_select on public.comments;
create policy comments_select on public.comments
  for select to authenticated using (private.can_view_run(run_id));
drop policy if exists comments_insert_own on public.comments;
create policy comments_insert_own on public.comments
  for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_view_run(run_id));

drop policy if exists run_media_select on public.run_media;
create policy run_media_select on public.run_media
  for select to authenticated using (private.can_view_run(run_id));
drop policy if exists run_media_insert_own on public.run_media;
create policy run_media_insert_own on public.run_media
  for insert to authenticated
  with check (user_id = (select auth.uid()) and private.owns_run(run_id));

drop policy if exists generated_workouts_update_own on public.generated_workouts;
create policy generated_workouts_update_own on public.generated_workouts
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (run_id is null or private.owns_run(run_id)));

drop policy if exists user_achievements_insert_own on public.user_achievements;
create policy user_achievements_insert_own on public.user_achievements
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (run_id is null or private.owns_run(run_id)));

drop policy if exists groups_select_member on public.groups;
create policy groups_select_member on public.groups
  for select to authenticated
  using (private.is_group_member(id) or owner_id = (select auth.uid()));

drop policy if exists group_members_select_member on public.group_members;
create policy group_members_select_member on public.group_members
  for select to authenticated using (private.is_group_member(group_id));
drop policy if exists group_members_insert_owner on public.group_members;
create policy group_members_insert_owner on public.group_members
  for insert to authenticated
  with check (user_id = (select auth.uid()) and role = 'owner' and private.owns_group(group_id));
drop policy if exists group_members_delete on public.group_members;
create policy group_members_delete on public.group_members
  for delete to authenticated
  using ((user_id = (select auth.uid()) and role = 'member')
         or (private.owns_group(group_id) and user_id <> (select auth.uid())));

drop policy if exists workout_media_select_visible on storage.objects;
create policy workout_media_select_visible on storage.objects
  for select to authenticated
  using (bucket_id = 'workout-media'
         and private.can_view_run(public.try_uuid((storage.foldername(name))[2])));
drop policy if exists workout_media_insert_own on storage.objects;
create policy workout_media_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'workout-media'
              and (storage.foldername(name))[1] = (select auth.uid())::text
              and private.owns_run(public.try_uuid((storage.foldername(name))[2])));

-- ---------------------------------------------------------------- group RPCs → private.*
-- Same bodies as before; only the membership check changes schema.

create or replace function public.get_group_feed(
  p_group_id uuid,
  p_before timestamptz default null,
  p_before_id uuid default null,
  p_limit int default 20
) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(item order by started_at desc, id desc), '[]')
  from (
    select r.started_at, r.id,
           public.run_summary_json(r) || jsonb_build_object(
             'author', public.author_json(p),
             'has_kudo', exists (select 1 from public.kudos k
                                  where k.run_id = r.id and k.user_id = (select auth.uid()))
           ) as item
    from public.runs r
    join public.profiles p on p.id = r.user_id
    where private.is_group_member(p_group_id)
      and r.visibility <> 'private'
      and r.user_id in (select m.user_id from public.group_members m where m.group_id = p_group_id)
      and (p_before is null
           or (r.started_at, r.id) < (p_before, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff')))
    order by r.started_at desc, r.id desc
    limit least(greatest(p_limit, 1), 50)
  ) feed;
$$;

create or replace function public.group_leaderboard(p_group_id uuid, p_since timestamptz)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(row_json order by distance_m desc, runs desc, name), '[]')
  from (
    select p.full_name as name,
           coalesce(sum(r.distance_m), 0) as distance_m,
           count(r.id) as runs,
           jsonb_build_object(
             'author', public.author_json(p),
             'distance_m', coalesce(sum(r.distance_m), 0),
             'runs', count(r.id),
             'moving_time_s', coalesce(sum(r.moving_time_s), 0)
           ) as row_json
    from public.group_members m
    join public.profiles p on p.id = m.user_id
    left join public.runs r
      on r.user_id = m.user_id and r.started_at >= p_since
     and r.visibility <> 'private' and r.is_plausible
    where m.group_id = p_group_id and private.is_group_member(p_group_id)
    group by p.id, p.full_name
  ) ranking;
$$;

create or replace function public.list_my_groups()
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', g.id,
           'name', g.name,
           'invite_code', g.invite_code,
           'owner_id', g.owner_id,
           'member_count', (select count(*) from public.group_members m where m.group_id = g.id),
           'created_at', g.created_at
         ) order by g.created_at desc), '[]')
  from public.groups g
  where private.is_group_member(g.id);
$$;

-- ---------------------------------------------------------------- drop the exposed copies
-- Nothing references them any more (policies above now point at private.*).

drop function if exists public.can_view_run(uuid);
drop function if exists public.can_view_run_row(uuid, public.run_visibility);
drop function if exists public.shares_group_with(uuid);
drop function if exists public.owns_run(uuid);
drop function if exists public.is_group_member(uuid);
drop function if exists public.owns_group(uuid);
