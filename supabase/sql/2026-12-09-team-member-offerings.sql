-- Console → Members (Xan, Dec 9, 2026): clicking a member shows everything they offer — one-on-one sessions,
-- gatherings and space offerings — with a way for the team to take any of it down.

create or replace function public.team_member_offerings(p_member uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_team boolean;
begin
  perform public.team_require();
  v_team := exists (select 1 from public.team_members t where t.user_id = p_member);
  return json_build_object(
    'sessions', coalesce((select json_agg(json_build_object('id', s.id, 'title', s.title, 'meta', concat_ws(' · ', nullif(s.duration, ''), nullif(s.price_note, '')), 'status', s.status, 'at', s.created_at) order by s.created_at desc)
      from public.services s where s.owner_id = p_member), '[]'),
    'gatherings', coalesce((select json_agg(json_build_object('id', e.id, 'title', e.title, 'meta', concat_ws(' · ', to_char(e.start_date, 'Mon DD, YYYY'), nullif(e.venue, '')), 'status', e.status, 'at', e.start_date) order by e.start_date desc nulls last)
      from (select * from public.community_events e
             where e.facilitator_id = p_member
                or e.space_id in (select id from public.spaces where owner_id = p_member)
                or (not v_team and e.submitted_by = p_member)
             order by e.start_date desc nulls last limit 100) e), '[]'),
    'offerings', coalesce((select json_agg(json_build_object('id', o.id, 'title', o.title, 'meta', concat_ws(' · ', to_char(o.start_date, 'Mon DD, YYYY'), case when o.price_usd is not null then '$' || o.price_usd end), 'status', o.status, 'at', o.created_at) order by o.created_at desc)
      from public.offerings o where o.owner_id = p_member or o.facilitator_id = p_member or o.space_id in (select id from public.spaces where owner_id = p_member)), '[]')
  );
end $$;
revoke all on function public.team_member_offerings(uuid) from public, anon;
grant execute on function public.team_member_offerings(uuid) to authenticated;

-- take one thing down; the member is told why (when a reason is given)
create or replace function public.team_take_down(p_kind text, p_id uuid, p_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare v_title text; v_owner uuid;
begin
  perform public.team_require();
  if p_kind = 'session' then
    update public.services set status = 'removed' where id = p_id returning title, owner_id into v_title, v_owner;
  elsif p_kind = 'gathering' then
    update public.community_events set status = 'declined' where id = p_id returning title, coalesce(facilitator_id,
      (select owner_id from public.spaces where id = space_id),
      case when not exists (select 1 from public.team_members t where t.user_id = submitted_by) then submitted_by end) into v_title, v_owner;
  elsif p_kind = 'offering' then
    update public.offerings set status = 'declined' where id = p_id returning title, owner_id into v_title, v_owner;
  else
    raise exception 'unknown kind %', p_kind;
  end if;
  if v_title is null then raise exception 'not found'; end if;
  perform public.team_log('took_down_' || p_kind, p_kind, p_id::text, v_title);
  if v_owner is not null then
    perform public.notify_member(v_owner, 'taken_down', 'Taken down from Xanadu',
      coalesce(v_title, 'Something you posted') || ' is no longer on Xanadu.' || case when coalesce(trim(p_note), '') <> '' then ' ' || trim(p_note) else ' Message the Xanadu team if you have questions.' end,
      '/messages/team', true, null);
  end if;
end $$;
revoke all on function public.team_take_down(text, uuid, text) from public, anon;
grant execute on function public.team_take_down(text, uuid, text) to authenticated;
