-- Dec 5, 2026 (later): Xan narrowed the gate. Every member can now say they're going, see who's going, read and leave
-- reviews, join Community and message. Only one-on-one sessions wait ("coming soon") until the team opens them in the
-- console, once Facilitators are on Xanadu offering their services. Applied as migration sessions_gate.
-- app_release.seekers_open now means "one-on-one sessions are open to Seekers".

-- who can book sessions: once sessions are open, or approved hosts, or the team
create or replace function public.sessions_access(u uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select seekers_open from public.app_release where id = 1), false)
      or exists (select 1 from public.profiles p where p.id = u and (p.container_status = 'approved' or p.facilitator_status = 'approved'))
      or exists (select 1 from public.team_members t where t.user_id = u)
$$;
revoke all on function public.sessions_access(uuid) from public, anon;
grant execute on function public.sessions_access(uuid) to authenticated;

-- everything else is open to every member again (has_access is used by the going, reviews, Community and message rules)
create or replace function public.has_access(u uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select u is not null
$$;

-- sessions: interest in a session waits for the doors
alter policy "service_interest: doors open" on public.service_interest with check (public.sessions_access((select auth.uid())));

-- the app asks this to decide whether the Sessions pages are open
create or replace function public.my_access() returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and public.sessions_access(auth.uid())
$$;

-- opening sessions tells everyone who was waiting (once)
create or replace function public.team_set_seekers_open(p_open boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare was boolean; n int := 0; m record;
begin
  if not public.team_is_admin() then raise exception 'Only an admin can open or close sessions.' using errcode = '42501'; end if;
  select seekers_open into was from public.app_release where id = 1 for update;
  update public.app_release set seekers_open = p_open,
    opened_at = case when p_open and not was then now() else opened_at end,
    opened_by = case when p_open and not was then auth.uid() else opened_by end
   where id = 1;
  perform public.team_log(case when p_open then 'open_sessions' else 'close_sessions' end, 'release', 'sessions', null);
  if p_open and not was then
    for m in select p.id from public.profiles p
              where p.onboarded and coalesce(p.container_status, '') <> 'approved' and coalesce(p.facilitator_status, '') <> 'approved'
                and not exists (select 1 from public.team_members t where t.user_id = p.id)
                and not exists (select 1 from public.notifications x where x.user_id = p.id and x.kind = 'doors_open') loop
      perform public.notify_member(m.id, 'doors_open', 'One-on-one sessions are open on Xanadu ✦',
        'You can now book private sessions with personally reviewed guides: bodywork, guidance, private classes and more.',
        '/sessions', true);
      n := n + 1;
    end loop;
  end if;
  return jsonb_build_object('seekers_open', p_open, 'notified', n);
end $$;
