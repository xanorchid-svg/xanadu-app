-- Repeating gatherings (Xan, Dec 9, 2026). A series saves the pattern once; every date is its own real
-- community_events row (so going, reviews, claims, search and the map work per date). Dates are kept
-- 90 days ahead and topped up nightly. Approving, declining or claiming one date carries to the series' future dates.

create table if not exists public.event_series (
  id uuid primary key default gen_random_uuid(),
  freq text not null check (freq in ('weekly', 'biweekly', 'monthly_date', 'monthly_weekday')),
  weekdays int[] not null default '{}',          -- ISO days, 1 = Monday … 7 = Sunday (weekly / biweekly)
  starts_on date not null,
  ends_on date,
  max_count int check (max_count is null or max_count between 1 and 200),
  skip_dates date[] not null default '{}',
  template_id uuid references public.community_events on delete set null,
  label text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.event_series enable row level security;
drop policy if exists "event_series: anyone reads" on public.event_series;
create policy "event_series: anyone reads" on public.event_series for select using (true);

alter table public.community_events add column if not exists series_id uuid references public.event_series on delete set null;
alter table public.community_events add column if not exists repeat_label text not null default '';
create index if not exists community_events_series_idx on public.community_events (series_id, start_date);

create or replace function public.cr_today() returns date language sql stable as $$ select (now() at time zone 'America/Costa_Rica')::date $$;

create or replace function public.series_label(p_freq text, p_weekdays int[], p_start date) returns text
language sql immutable set search_path = '' as $$
  with names(n, d) as (values (1,'Monday'),(2,'Tuesday'),(3,'Wednesday'),(4,'Thursday'),(5,'Friday'),(6,'Saturday'),(7,'Sunday')),
  days as (select string_agg(d, ' & ' order by n) s from names where n = any(case when coalesce(cardinality(p_weekdays), 0) = 0 then array[extract(isodow from p_start)::int] else p_weekdays end)),
  nth as (select ceil(extract(day from p_start) / 7.0)::int k)
  select case p_freq
    when 'weekly' then 'Every ' || (select s from days)
    when 'biweekly' then 'Every other ' || (select s from days)
    when 'monthly_date' then 'Monthly on the ' || extract(day from p_start)::int ||
      case when extract(day from p_start)::int in (11,12,13) then 'th' when extract(day from p_start)::int % 10 = 1 then 'st'
           when extract(day from p_start)::int % 10 = 2 then 'nd' when extract(day from p_start)::int % 10 = 3 then 'rd' else 'th' end
    else 'Every ' || (select case k when 1 then '1st' when 2 then '2nd' when 3 then '3rd' else k || 'th' end from nth) || ' ' ||
      (select d from names where n = extract(isodow from p_start)::int) || ' of the month'
  end
$$;

-- every date of a series from its start up to p_until (respecting its end date, count and skipped dates)
create or replace function public.series_dates(p_series uuid, p_until date) returns setof date
language plpgsql stable set search_path = '' as $$
declare s public.event_series; wd int[]; monday date; m date; k int; d date; n int := 0; last date;
begin
  select * into s from public.event_series where id = p_series;
  if s.id is null then return; end if;
  last := least(p_until, coalesce(s.ends_on, p_until));
  wd := case when coalesce(cardinality(s.weekdays), 0) = 0 then array[extract(isodow from s.starts_on)::int] else s.weekdays end;
  if s.freq in ('weekly', 'biweekly') then
    monday := s.starts_on - (extract(isodow from s.starts_on)::int - 1);
    for d in select g::date from generate_series(s.starts_on, last, interval '1 day') g loop
      continue when not (extract(isodow from d)::int = any(wd));
      continue when s.freq = 'biweekly' and ((d - monday) / 7) % 2 <> 0;
      n := n + 1; exit when s.max_count is not null and n > s.max_count;
      continue when d = any(s.skip_dates);
      return next d;
    end loop;
  else
    k := ceil(extract(day from s.starts_on) / 7.0)::int;
    m := date_trunc('month', s.starts_on)::date;
    while m <= last loop
      if s.freq = 'monthly_date' then
        d := m + (extract(day from s.starts_on)::int - 1);
        if extract(month from d) <> extract(month from m) then d := null; end if;   -- no 31st this month
      else
        d := m + ((extract(isodow from s.starts_on)::int - extract(isodow from m)::int + 7) % 7) + (k - 1) * 7;
        if extract(month from d) <> extract(month from m) then d := null; end if;   -- no 5th Friday this month
      end if;
      if d is not null and d >= s.starts_on and d <= last then
        n := n + 1; exit when s.max_count is not null and n > s.max_count;
        if not (d = any(s.skip_dates)) then return next d; end if;
      end if;
      m := (m + interval '1 month')::date;
    end loop;
  end if;
end $$;

-- add any missing dates up to 90 days ahead, copied from the series' first listing
create or replace function public.expand_series(p_series uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare s public.event_series; t public.community_events; d date; v_len int; v_added int := 0;
begin
  select * into s from public.event_series where id = p_series and active;
  if s.id is null then return 0; end if;
  select * into t from public.community_events where id = s.template_id;
  if t.id is null then
    select * into t from public.community_events where series_id = p_series order by start_date desc limit 1;
  end if;
  if t.id is null or t.status = 'declined' then return 0; end if;
  v_len := coalesce(t.end_date - t.start_date, 0);
  for d in select public.series_dates(p_series, public.cr_today() + 90) loop
    continue when d < public.cr_today();
    continue when exists (select 1 from public.community_events where series_id = p_series and start_date = d);
    begin
      insert into public.community_events (submitted_by, title, description, start_date, end_date, start_time, end_time, venue, town,
        price_note, contact, link, tags, photo_url, aligned, status, reviewed_at, space_id, facilitator_id, host, series_id, repeat_label)
      values (t.submitted_by, t.title, t.description, d, case when v_len > 0 then d + v_len end, t.start_time, t.end_time, t.venue, t.town,
        t.price_note, t.contact, t.link, t.tags, t.photo_url, t.aligned, t.status, t.reviewed_at, t.space_id, t.facilitator_id, t.host, p_series, s.label);
      v_added := v_added + 1;
    exception when others then
      raise warning 'expand_series % on %: %', p_series, d, sqlerrm;  -- one bad date never stops the rest
    end;
  end loop;
  return v_added;
end $$;
revoke all on function public.expand_series(uuid) from public, anon, authenticated;

create or replace function public.expand_all_series() returns int
language sql security definer set search_path = '' as $$
  select coalesce(sum(public.expand_series(id)), 0)::int from public.event_series where active
$$;
revoke all on function public.expand_all_series() from public, anon, authenticated;

-- turn one listing into the first date of a series (internal; checks are in the callers)
create or replace function public.make_event_series(p_event uuid, p_freq text, p_weekdays int[] default '{}', p_ends_on date default null, p_count int default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare e public.community_events; v_id uuid; v_days int[];
begin
  select * into e from public.community_events where id = p_event;
  if e.id is null or e.start_date is null then raise exception 'Please add the first date.'; end if;
  if e.series_id is not null then return e.series_id; end if;
  if p_freq not in ('weekly', 'biweekly', 'monthly_date', 'monthly_weekday') then raise exception 'Unknown repeat'; end if;
  v_days := array(select distinct x from unnest(coalesce(p_weekdays, '{}')) x where x between 1 and 7 order by x);
  if p_freq in ('weekly', 'biweekly') and not (extract(isodow from e.start_date)::int = any(v_days)) then
    v_days := array(select distinct x from unnest(v_days || extract(isodow from e.start_date)::int) x order by x);
  end if;
  insert into public.event_series (freq, weekdays, starts_on, ends_on, max_count, template_id, label)
  values (p_freq, case when p_freq in ('weekly', 'biweekly') then v_days else '{}' end, e.start_date,
    case when p_ends_on is not null and p_ends_on >= e.start_date then p_ends_on end,
    case when p_count between 1 and 200 then p_count end, e.id,
    public.series_label(p_freq, v_days, e.start_date))
  returning id into v_id;
  update public.community_events set series_id = v_id, repeat_label = (select label from public.event_series where id = v_id) where id = e.id;
  perform public.expand_series(v_id);
  return v_id;
end $$;
revoke all on function public.make_event_series(uuid, text, int[], date, int) from public, anon, authenticated;

-- members (or the team) make their own shared listing repeat
create or replace function public.create_event_series(p_event uuid, p_freq text, p_weekdays int[] default '{}', p_ends_on date default null, p_count int default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare e public.community_events;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into e from public.community_events where id = p_event;
  if e.id is null then raise exception 'Event not found'; end if;
  if e.submitted_by is distinct from auth.uid() and e.facilitator_id is distinct from auth.uid()
     and not exists (select 1 from public.spaces s where s.id = e.space_id and s.owner_id = auth.uid())
     and not public.is_team() then
    raise exception 'Only the person who shared it can make it repeat.';
  end if;
  return public.make_event_series(p_event, p_freq, p_weekdays, p_ends_on, p_count);
end $$;
revoke all on function public.create_event_series(uuid, text, int[], date, int) from public, anon;
grant execute on function public.create_event_series(uuid, text, int[], date, int) to authenticated;

-- approving, declining or claiming one date carries to the series' upcoming dates
create or replace function public.event_series_follow() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.series_id is null or pg_trigger_depth() > 1 then return new; end if;
  if new.status is distinct from old.status then
    update public.community_events set status = new.status, reviewed_at = new.reviewed_at
     where series_id = new.series_id and id <> new.id and start_date >= public.cr_today() and status = old.status;
    if new.status = 'live' then perform public.expand_series(new.series_id); end if;
  end if;
  if new.facilitator_id is distinct from old.facilitator_id or new.space_id is distinct from old.space_id then
    update public.community_events set facilitator_id = new.facilitator_id, space_id = new.space_id
     where series_id = new.series_id and id <> new.id and start_date >= public.cr_today();
  end if;
  return new;
end $$;
drop trigger if exists event_series_follow on public.community_events;
create trigger event_series_follow after update of status, facilitator_id, space_id on public.community_events
  for each row execute function public.event_series_follow();

-- top up every series each night (00:17 Costa Rica)
select cron.unschedule('expand-event-series') where exists (select 1 from cron.job where jobname = 'expand-event-series');
select cron.schedule('expand-event-series', '17 6 * * *', $$select public.expand_all_series()$$);

-- the website's share form can ask for a repeat: p.repeat = { freq, weekdays: [1..7], ends_on, count }
create or replace function public.submit_public_event(p jsonb)
 returns uuid language plpgsql security definer set search_path to '' as $function$
declare
  v_id uuid;
  v_email text := lower(trim(coalesce(p->>'email', '')));
  v_name text := left(trim(coalesce(p->>'name', '')), 120);
  v_title text := left(trim(coalesce(p->>'title', '')), 160);
  v_start date := nullif(p->>'start_date', '')::date;
  v_end date := nullif(p->>'end_date', '')::date;
  v_role text := coalesce(nullif(p->>'role', ''), '');
  r jsonb := p->'repeat';
begin
  if char_length(v_title) < 3 then raise exception 'Please add the name of the ritual.'; end if;
  if v_name = '' then raise exception 'Please add your name.'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Please add a valid email so we can confirm it with you.'; end if;
  if v_start is null or v_start < (now() at time zone 'America/Costa_Rica')::date then raise exception 'Please add a date that hasn’t passed yet.'; end if;
  if v_end is not null and v_end < v_start then v_end := v_start; end if;
  if v_role not in ('', 'facilitator', 'container', 'both', 'neither') then v_role := ''; end if;
  if (select count(*) from public.event_submitters where email = v_email and created_at > now() - interval '1 day') >= 5 then
    raise exception 'You’ve shared a lot of rituals today. Please try again tomorrow, or write to networkxanadu@gmail.com.';
  end if;
  if (select count(*) from public.event_submitters where via = 'website' and created_at > now() - interval '1 hour') >= 40 then
    raise exception 'Lots of rituals are coming in right now. Please try again in a little while.';
  end if;

  insert into public.community_events (title, description, start_date, end_date, start_time, end_time, venue, town, price_note, contact, link, tags, status)
  values (
    v_title,
    left(trim(coalesce(p->>'description', '')), 2000),
    v_start, v_end,
    left(trim(coalesce(p->>'start_time', '')), 20),
    left(trim(coalesce(p->>'end_time', '')), 20),
    left(trim(coalesce(p->>'venue', '')), 160),
    left(trim(coalesce(p->>'town', '')), 120),
    left(trim(coalesce(p->>'price_note', '')), 120),
    left(trim(coalesce(p->>'contact', '')), 200),
    left(trim(coalesce(p->>'link', '')), 500),
    coalesce(array(select jsonb_array_elements_text(coalesce(p->'tags', '[]'::jsonb)) limit 6), '{}'),
    'pending'
  ) returning id into v_id;

  insert into public.event_submitters (event_id, name, email, phone, role, via)
  values (v_id, v_name, v_email, left(trim(coalesce(p->>'phone', '')), 40), v_role, 'website');

  if r is not null and coalesce(r->>'freq', '') in ('weekly', 'biweekly', 'monthly_date', 'monthly_weekday') then
    perform public.make_event_series(v_id, r->>'freq',
      coalesce(array(select (x)::int from jsonb_array_elements_text(coalesce(r->'weekdays', '[]'::jsonb)) x), '{}'),
      nullif(r->>'ends_on', '')::date, nullif(r->>'count', '')::int);
  end if;

  perform net.http_post(
    url := 'https://gutqzqxybcnnpwfbkjsq.supabase.co/functions/v1/notify',
    body := jsonb_build_object('event_received', v_id),
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
  return v_id;
end $function$;
