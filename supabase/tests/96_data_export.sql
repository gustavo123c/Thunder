-- get_my_run_track: the caller's own track for the GPX export, nobody else's.

insert into auth.users (id) values
  ('aaaaaaaa-0000-0000-0000-000000000001'),
  ('cccccccc-0000-0000-0000-000000000003');

create temp table payload as select $json${
  "client_id": "5f8a1e2c-1111-4222-8333-944455556666",
  "title": "Corrida matinal", "visibility": "public",
  "started_at": "2026-11-25T09:00:00.000Z", "ended_at": "2026-11-25T09:22:00.000Z",
  "elapsed_time_s": 1320, "moving_time_s": 1198, "distance_m": 3594.2,
  "route": [[-46.63, -23.55], [-46.62, -23.54]],
  "points": [
    {"seq": 1, "segment": 1, "t": 1795597330000, "lat": -23.54, "lon": -46.62, "alt": null, "acc": 4, "speed": 3.1},
    {"seq": 0, "segment": 0, "t": 1795597200000, "lat": -23.55, "lon": -46.63, "alt": 760, "acc": 5, "speed": 3}
  ],
  "splits": []
}$json$::jsonb as body;
create temp table no_points as select $json${
  "client_id": "5f8a1e2c-1111-4222-8333-000000000002",
  "title": "Sem pontos", "visibility": "private",
  "started_at": "2026-11-26T09:00:00.000Z", "ended_at": "2026-11-26T09:10:00.000Z",
  "elapsed_time_s": 600, "moving_time_s": 600, "distance_m": 1500,
  "route": [[-46.60, -23.50], [-46.61, -23.51]],
  "points": [], "splits": []
}$json$::jsonb as body;
grant select on payload, no_points to authenticated, anon;

set role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
create temp table ids as
  select public.finish_run((select body from payload)) as with_points,
         public.finish_run((select body from no_points)) as without_points;
grant select on ids to authenticated, anon;

create temp table track as
  select public.get_my_run_track((select with_points from ids)) as t;
select pg_temp.check(
  jsonb_array_length((select t -> 'points' from track)) = 2, 'returns every stored point');
select pg_temp.check(
  (select t -> 'points' -> 0 ->> 0 from track)::numeric = -23.55
  and (select t -> 'points' -> 0 ->> 1 from track)::numeric = -46.63
  and (select t -> 'points' -> 0 ->> 2 from track)::numeric = 760
  and (select t -> 'points' -> 0 ->> 4 from track)::int = 0,
  'points come as [lat, lon, altitude, time, segment] in recording order');
select pg_temp.check(
  (select (t -> 'points' -> 0 ->> 3)::timestamptz from track) = '2026-11-25T09:00:00Z',
  'point time is the recorded time');
select pg_temp.check(
  (select t -> 'points' -> 1 -> 2 from track) = 'null'::jsonb, 'missing altitude stays null');
select pg_temp.check((select t -> 'route' from track) = 'null'::jsonb, 'no route when points exist');

select pg_temp.check(
  jsonb_array_length(public.get_my_run_track((select without_points from ids)) -> 'route') = 2
  and jsonb_array_length(public.get_my_run_track((select without_points from ids)) -> 'points') = 0,
  'falls back to the simplified route when the run has no points');

-- Another runner: the run is public, but its track is not exported to them.
select pg_temp.as_user('cccccccc-0000-0000-0000-000000000003');
select pg_temp.check(
  (select count(*) from public.runs where id = (select with_points from ids)) = 1,
  'the other runner can see the public run');
select pg_temp.check(
  public.get_my_run_track((select with_points from ids)) is null,
  'but gets no track from it');

reset role;
set role anon;
select pg_temp.expect_error(
  $$select public.get_my_run_track('00000000-0000-0000-0000-000000000000')$$, '42501');
reset role;
