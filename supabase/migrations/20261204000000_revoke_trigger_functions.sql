-- -----------------------------------------------------------------------------
-- Trigger-only functions should not be callable through the API (Supabase
-- linter 0028/0029). Postgres does not check EXECUTE when a trigger fires, so
-- the triggers keep working. rls_auto_enable is Supabase's own event trigger
-- that enables RLS on new public tables; it only exists on the hosted project.
-- -----------------------------------------------------------------------------
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.sync_kudos_count() from public, anon, authenticated;
revoke execute on function public.sync_comments_count() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public.enforce_run_media_limit() from public, anon, authenticated;
revoke execute on function public.check_achievement() from public, anon, authenticated;

do $$
begin
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = 'rls_auto_enable'
  ) then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;
