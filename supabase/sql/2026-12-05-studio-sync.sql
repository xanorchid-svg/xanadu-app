-- Daily refresh of the studios' class timetables on Gatherings (Dec 5, 2026). Edge function: studio-sync.
create extension if not exists pg_cron;

create table if not exists public.studio_sources (
  studio text primary key,
  url text not null,
  venue text not null default '',
  town text not null default '',
  contact text not null default '',
  link text not null default '',
  price_note text not null default '',
  notes text not null default '',
  instructions text not null default '',
  active boolean not null default true,
  last_run_at timestamptz, last_ok boolean, last_count int, last_note text
);
alter table public.studio_sources enable row level security;

create table if not exists public.studio_sync_config (id int primary key default 1 check (id = 1), key text not null);
alter table public.studio_sync_config enable row level security;
insert into public.studio_sync_config (id, key) values (1, encode(extensions.gen_random_bytes(24), 'hex')) on conflict (id) do nothing;

-- one call per studio, so each reads in its own time
create or replace function public.run_studio_sync() returns void language plpgsql security definer set search_path = '' as $$
declare s record; k text;
begin
  select key into k from public.studio_sync_config where id = 1;
  for s in select studio from public.studio_sources where active loop
    perform net.http_post(
      url := 'https://gutqzqxybcnnpwfbkjsq.supabase.co/functions/v1/studio-sync',
      body := jsonb_build_object('studio', s.studio),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-key', k),
      timeout_milliseconds := 30000
    );
  end loop;
end $$;
revoke all on function public.run_studio_sync() from public, anon, authenticated;

-- the team sees how each studio's last check went
create or replace function public.team_studio_sources() returns setof public.studio_sources language plpgsql security definer set search_path = '' as $$
begin
  perform public.team_require();
  return query select * from public.studio_sources order by studio;
end $$;
revoke all on function public.team_studio_sources() from public, anon;
grant execute on function public.team_studio_sources() to authenticated;
