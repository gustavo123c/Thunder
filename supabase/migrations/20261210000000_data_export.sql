-- Data export (LGPD, Configurações → Privacidade): the signed-in runner's own track, for the
-- GPX files the app builds on the device. Only the caller's runs: null for anyone else's run
-- (even a public one), so the export never carries another person's location history.
--
-- points: [lat, lon, altitude_m, recorded_at, segment] in recording order.
-- route:  the simplified route ([lon, lat] pairs), only when the run has no stored points.

create or replace function public.get_my_run_track(p_run_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
           'points', coalesce(pts.points, '[]'::jsonb),
           'route', case
                      when pts.points is null and r.route is not null
                      then extensions.st_asgeojson(r.route, 7)::jsonb -> 'coordinates'
                    end)
    from public.runs r
    left join lateral (
      select jsonb_agg(jsonb_build_array(
               round(extensions.st_y(p.location::extensions.geometry)::numeric, 7),
               round(extensions.st_x(p.location::extensions.geometry)::numeric, 7),
               p.altitude_m,
               p.recorded_at,
               p.segment) order by p.seq) as points
        from public.run_points p
       where p.run_id = r.id
    ) pts on true
   where r.id = p_run_id
     and r.user_id = (select auth.uid());
$$;

revoke execute on function public.get_my_run_track(uuid) from public, anon;
grant execute on function public.get_my_run_track(uuid) to authenticated;
