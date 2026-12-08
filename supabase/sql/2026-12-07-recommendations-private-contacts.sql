-- Dec 7, 2026 (Xan): tighten the public "Looking for something else?" directory.
-- Phone numbers and emails came from the community WhatsApp groups, so the public website and app no longer
-- get them. The team still sees everything in Console -> Local directory, and shares a number when someone asks.
-- Internal notes (caution, source) were never meant to be public either.

-- 1. A flag the public can read, so the site can offer "Ask us for their number".
alter table public.community_recommendations
  add column if not exists has_contact boolean
  generated always as (coalesce(nullif(phone, ''), nullif(email, '')) is not null) stored;

-- 2. Column-level reads: everything except phone, email, caution and source.
revoke select on public.community_recommendations from anon, authenticated;
grant select (id, ask, category, specialty, name, about, area, website, instagram, google_place_id,
              mentions, asked_on, status, created_at, updated_at, has_contact)
  on public.community_recommendations to anon, authenticated;

-- 3. The team's full view, for the console.
create or replace function public.team_list_recommendations()
returns setof public.community_recommendations
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_team() then raise exception 'not allowed'; end if;
  return query select * from public.community_recommendations order by category, ask, mentions desc, name;
end $$;

create or replace function public.team_set_recommendation_status(p_id uuid, p_status text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_team() then raise exception 'not allowed'; end if;
  if p_status not in ('live', 'review', 'hidden') then raise exception 'bad status'; end if;
  update public.community_recommendations set status = p_status, updated_at = now() where id = p_id;
end $$;

revoke execute on function public.team_list_recommendations() from public, anon;
revoke execute on function public.team_set_recommendation_status(uuid, text) from public, anon;
grant execute on function public.team_list_recommendations() to authenticated;
grant execute on function public.team_set_recommendation_status(uuid, text) to authenticated;
