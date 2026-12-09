-- Search by instructor (Xan, Dec 9, 2026): each gathering carries its host's name and handle so searching
-- "Katharina" or "tiamat" finds her classes. Filled from the linked Facilitator (or space) when empty; the team can edit it.
alter table public.community_events add column if not exists host text not null default '';

create or replace function public.fill_event_host() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(trim(new.host), '') = '' then
    if new.facilitator_id is not null then
      select coalesce(trim(name), '') into new.host from public.profiles where id = new.facilitator_id;
    elsif new.space_id is not null then
      select coalesce(trim(name), '') into new.host from public.spaces where id = new.space_id;
    end if;
    new.host := coalesce(new.host, '');
  end if;
  return new;
end $$;
drop trigger if exists fill_event_host on public.community_events;
create trigger fill_event_host before insert or update of facilitator_id, space_id, host on public.community_events
  for each row execute function public.fill_event_host();

-- TIAMAT (@tiamat_yoga) is Katharina Ferriols, an approved Facilitator
update public.community_events
   set facilitator_id = '29f216a9-f1a1-4fef-885d-b76e8c231de3', host = 'Katharina Ferriols · TIAMAT @tiamat_yoga'
 where id in ('0b45f668-3291-455a-86cf-8260e924c923', '537d57dc-4e78-4b87-8495-e1cbdbadcc65');

-- everything else already linked to a host
update public.community_events set host = host where coalesce(host, '') = '' and (facilitator_id is not null or space_id is not null);
