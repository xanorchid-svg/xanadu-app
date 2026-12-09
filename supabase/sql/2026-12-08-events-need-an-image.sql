-- Dec 8, 2026 (Xan): no event goes live without a flyer or image.
-- community_events need photo_url; offerings need cover_url, or a space with photos (the card falls back to the space's first photo).
-- Anything added as live without one (e.g. an automatic WhatsApp import) is kept in review instead; approving one without an image
-- is refused with "Add a flyer or image before this goes live." Applied as migration events_need_an_image.
-- Named zz_ so it runs after the other before-triggers (they fire in name order). Not security definer (see the Oct 21 guard lesson).

create or replace function public.require_event_image() returns trigger language plpgsql set search_path = '' as $$
declare img text; fallback boolean := false;
begin
  if new.status is distinct from 'live' then return new; end if;
  if tg_table_name = 'community_events' then
    img := new.photo_url;
  else
    img := new.cover_url;
    if new.space_id is not null then
      select coalesce(array_length(s.photos, 1), 0) > 0 into fallback from public.spaces s where s.id = new.space_id;
    end if;
  end if;
  if coalesce(img, '') <> '' or coalesce(fallback, false) then return new; end if;
  if tg_op = 'INSERT' then
    new.status := 'pending';
    return new;
  end if;
  raise exception 'Add a flyer or image before this goes live.' using errcode = 'P0001';
end $$;

drop trigger if exists zz_require_event_image on public.community_events;
create trigger zz_require_event_image before insert or update on public.community_events
  for each row execute function public.require_event_image();
drop trigger if exists zz_require_event_image on public.offerings;
create trigger zz_require_event_image before insert or update on public.offerings
  for each row execute function public.require_event_image();

-- the console can add an image to an event someone shared without one
create or replace function public.team_set_event_image(p_event uuid, p_url text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.team_require();
  if coalesce(trim(p_url), '') !~ '^https://' then raise exception 'That image address doesn’t look right.'; end if;
  update public.community_events set photo_url = trim(p_url), updated_at = now() where id = p_event;
  if not found then raise exception 'event not found'; end if;
  perform public.team_log('community_event_image', 'community_event', p_event::text, null);
end $$;
revoke all on function public.team_set_event_image(uuid, text) from public, anon;
grant execute on function public.team_set_event_image(uuid, text) to authenticated;
