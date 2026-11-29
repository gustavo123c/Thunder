-- -----------------------------------------------------------------------------
-- Keep-alive: a one-row table touched every 3 days by pg_cron, so the free
-- Supabase project has periodic database activity. Applied to the hosted
-- project through the Supabase MCP on 2026-11-29; kept here so the repo matches.
-- -----------------------------------------------------------------------------
create table if not exists public.keep_alive (
  id int primary key default 1 check (id = 1),
  last_ping timestamptz not null default now()
);

insert into public.keep_alive (id, last_ping)
values (1, now())
on conflict (id) do nothing;

alter table public.keep_alive enable row level security;

drop policy if exists "Permitir leitura publica do ping" on public.keep_alive;
create policy "Permitir leitura publica do ping"
  on public.keep_alive
  for select
  using (true);

-- Only reads from the API; writes come from the pg_cron job (runs as postgres).
revoke all on public.keep_alive from anon, authenticated;
grant select on public.keep_alive to anon, authenticated;

-- pg_cron exists on Supabase but not on plain Postgres (local SQL tests): only
-- schedule where available. cron.schedule with an existing name updates the job.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema extensions;
    perform cron.schedule(
      'supabase-keep-alive-ping',
      '0 3 */3 * *',
      $job$update public.keep_alive set last_ping = now() where id = 1;$job$
    );
  end if;
end;
$$;
