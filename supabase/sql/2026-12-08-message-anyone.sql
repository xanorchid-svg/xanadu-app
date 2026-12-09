-- Messages (Xan, Dec 8, 2026): Seekers can start a conversation with any member — hosts, Containers,
-- Facilitators and other Seekers — from "New message" or from a page. Approved hosts can message other
-- approved hosts. Hosts still can't cold-message Seekers (Seekers write first). Removed and blocked members are left out.

create or replace function public.can_start_thread(me_id uuid, them_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select me.id <> them.id
       and me.onboarded and not coalesce(me.community_removed, false)
       and them.onboarded and not coalesce(them.community_removed, false)
       and not public.is_blocked(me.id, them.id)
       and (
         (me.role = 'seeker' and (them.role = 'seeker' or them.container_status = 'approved' or them.facilitator_status = 'approved'))
         or ((me.container_status = 'approved' or me.facilitator_status = 'approved')
             and (them.container_status = 'approved' or them.facilitator_status = 'approved'))
       )
    from public.profiles me, public.profiles them
    where me.id = me_id and them.id = them_id), false)
$$;
revoke all on function public.can_start_thread(uuid, uuid) from public, anon;

create or replace function public.start_thread(p_recipient uuid, p_body text, p_space uuid default null, p_offering uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $function$
declare me public.profiles; them public.profiles; v_thread uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in again.'; end if;
  if coalesce(trim(p_body), '') = '' then raise exception 'Write a message first.'; end if;
  select * into me from public.profiles where id = auth.uid();
  select * into them from public.profiles where id = p_recipient;
  if them.id is null or them.id = me.id then raise exception 'This member isn''t available.'; end if;
  if public.is_blocked(me.id, them.id) then raise exception 'You can''t message this member.'; end if;
  if not public.has_access(me.id) then raise exception 'Messaging opens when Xanadu opens its doors to you. We''ll email you.'; end if;

  select id into v_thread from public.threads
   where least(starter, recipient) = least(me.id, them.id) and greatest(starter, recipient) = greatest(me.id, them.id);

  if v_thread is null then
    if not me.onboarded then raise exception 'Finish setting up your account first.'; end if;
    if not public.can_start_thread(me.id, them.id) then
      raise exception '%', case when me.role <> 'seeker' and coalesce(me.container_status, '') <> 'approved' and coalesce(me.facilitator_status, '') <> 'approved'
        then 'You can message other members once Xanadu has approved your profile.'
        else 'This member isn''t taking messages yet.' end;
    end if;
    insert into public.threads (starter, recipient, space_id, offering_id) values (me.id, them.id, p_space, p_offering)
      returning id into v_thread;
  end if;

  insert into public.thread_messages (thread_id, sender, body) values (v_thread, me.id, left(trim(p_body), 4000));
  return v_thread;
end $function$;

-- "New message": the members I can write to, searchable by name, space or town
create or replace function public.message_directory(p_q text default '')
returns table(id uuid, name text, photo_url text, role text, town text, space_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, coalesce(nullif(trim(p.name), ''), 'Xanadu member'), coalesce(p.photo_url, ''),
         case when p.container_status = 'approved' then 'container' when p.facilitator_status = 'approved' then 'facilitator' else 'seeker' end,
         coalesce(p.town, ''), s.name
  from public.profiles p
  left join lateral (select sp.name from public.spaces sp where sp.owner_id = p.id order by sp.created_at limit 1) s on p.container_status = 'approved'
  where auth.uid() is not null and public.has_access(auth.uid())
    and public.can_start_thread(auth.uid(), p.id)
    and (coalesce(trim(p_q), '') = '' or p.name ilike '%' || trim(p_q) || '%' or s.name ilike '%' || trim(p_q) || '%' or p.town ilike '%' || trim(p_q) || '%')
  order by (p.container_status = 'approved' or p.facilitator_status = 'approved') desc, lower(coalesce(p.name, ''))
  limit 60
$$;
revoke all on function public.message_directory(text) from public, anon;
grant execute on function public.message_directory(text) to authenticated;
