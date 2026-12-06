-- Dec 5, 2026: the release gate. Seekers can sign in (app, website, iPhone) but stay "on the list" until Xan opens the doors
-- in Console -> Settings. Until then they can set up their way of living, browse Gatherings, spaces and experiences;
-- who's going, reviews, Community and messaging members wait for the doors. Approved Containers/Facilitators and the
-- team always have full access. Applied as migration seeker_release.

create table if not exists public.app_release (
  id int primary key default 1 check (id = 1),
  seekers_open boolean not null default false,
  opened_at timestamptz,
  opened_by uuid
);
insert into public.app_release (id) values (1) on conflict (id) do nothing;
alter table public.app_release enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'app_release' and policyname = 'app_release: anyone reads') then
    create policy "app_release: anyone reads" on public.app_release for select to anon, authenticated using (true);
  end if;
end $$;

-- full access: the doors are open, or this member is an approved host, or on the Xanadu team
create or replace function public.has_access(u uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select seekers_open from public.app_release where id = 1), false)
      or exists (select 1 from public.profiles p where p.id = u and (p.container_status = 'approved' or p.facilitator_status = 'approved'))
      or exists (select 1 from public.team_members t where t.user_id = u)
$$;
revoke all on function public.has_access(uuid) from public, anon;
grant execute on function public.has_access(uuid) to authenticated;

create or replace function public.my_access() returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and public.has_access(auth.uid())
$$;
revoke all on function public.my_access() from public, anon;
grant execute on function public.my_access() to authenticated;

-- the doors, enforced in the database too (restrictive: added on top of the existing rules)
do $$
declare t text;
begin
  foreach t in array array['event_going', 'event_reviews', 'connections', 'direct_messages', 'member_locations', 'thread_messages', 'service_interest'] loop
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = t || ': doors open') then
      execute format('create policy %I on public.%I as restrictive for insert to authenticated with check (public.has_access((select auth.uid())))', t || ': doors open', t);
    end if;
  end loop;
end $$;

-- Community: both members need access
create or replace function public.in_community(u uuid) returns boolean language sql stable security definer set search_path = '' as $function$
  select exists (select 1 from public.profiles p where p.id = u and p.community_visible and p.onboarded and not p.community_removed
                 and (p.role = 'seeker' or p.facilitator_status = 'approved'))
    and exists (select 1 from public.profiles me where me.id = auth.uid() and me.community_visible and not me.community_removed)
    and public.has_access(u) and public.has_access(auth.uid())
$function$;

-- new conversations wait for the doors too (replies inside existing ones follow the thread_messages rule above)
create or replace function public.start_thread(p_recipient uuid, p_body text, p_space uuid DEFAULT NULL::uuid, p_offering uuid DEFAULT NULL::uuid)
 returns uuid language plpgsql security definer set search_path to '' as $function$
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
    -- coalesce: a role nobody applied for is null, and null must never count as "allowed"
    if not coalesce(
      (me.role = 'seeker' and (them.container_status = 'approved' or them.facilitator_status = 'approved'))
      or (me.facilitator_status = 'approved' and them.container_status = 'approved')
      or (me.container_status = 'approved' and them.facilitator_status = 'approved'), false
    ) then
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

-- Console: see and flip the doors
create or replace function public.team_release() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.team_require();
  return (select jsonb_build_object(
    'seekers_open', r.seekers_open, 'opened_at', r.opened_at,
    'waiting', (select count(*) from public.profiles p where p.onboarded and coalesce(p.container_status, '') <> 'approved' and coalesce(p.facilitator_status, '') <> 'approved'
                  and not exists (select 1 from public.team_members t where t.user_id = p.id)),
    'waitlist_only', (select count(*) from public.waitlist w where not exists (select 1 from auth.users u where lower(u.email) = w.email))
  ) from public.app_release r where r.id = 1);
end $$;
revoke all on function public.team_release() from public, anon;
grant execute on function public.team_release() to authenticated;

-- opening the doors emails and notifies everyone who was waiting (once); closing them again sends nothing
create or replace function public.team_set_seekers_open(p_open boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare was boolean; n int := 0; m record;
begin
  if not public.team_is_admin() then raise exception 'Only an admin can open or close the doors.' using errcode = '42501'; end if;
  select seekers_open into was from public.app_release where id = 1 for update;
  update public.app_release set seekers_open = p_open,
    opened_at = case when p_open and not was then now() else opened_at end,
    opened_by = case when p_open and not was then auth.uid() else opened_by end
   where id = 1;
  perform public.team_log(case when p_open then 'open_doors' else 'close_doors' end, 'release', 'seekers', null);
  if p_open and not was then
    for m in select p.id from public.profiles p
              where p.onboarded and coalesce(p.container_status, '') <> 'approved' and coalesce(p.facilitator_status, '') <> 'approved'
                and not exists (select 1 from public.team_members t where t.user_id = p.id)
                and not exists (select 1 from public.notifications x where x.user_id = p.id and x.kind = 'doors_open') loop
      perform public.notify_member(m.id, 'doors_open', 'Xanadu is open for you ✦',
        'Thank you for waiting. You can now see who''s going, read reviews, message guides and spaces, and meet the community near you.',
        '/discover', true);
      n := n + 1;
    end loop;
  end if;
  return jsonb_build_object('seekers_open', p_open, 'notified', n);
end $$;
revoke all on function public.team_set_seekers_open(boolean) from public, anon;
grant execute on function public.team_set_seekers_open(boolean) to authenticated;
