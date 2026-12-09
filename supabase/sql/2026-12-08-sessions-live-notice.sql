-- Dec 8, 2026 (Xan): Facilitators who add one-on-one sessions before sessions open are told they'll be live soon (in the app),
-- and when the team opens sessions in the console, every approved Facilitator with a live session is told (bell + email) once.
-- Applied as migration sessions_live_notice. Same as 2026-12-05-sessions-gate.sql's team_set_seekers_open, plus the second loop.

create or replace function public.team_set_seekers_open(p_open boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare was boolean; n int := 0; g int := 0; m record;
begin
  if not public.team_is_admin() then raise exception 'Only an admin can open or close sessions.' using errcode = '42501'; end if;
  select seekers_open into was from public.app_release where id = 1 for update;
  update public.app_release set seekers_open = p_open,
    opened_at = case when p_open and not was then now() else opened_at end,
    opened_by = case when p_open and not was then auth.uid() else opened_by end
   where id = 1;
  perform public.team_log(case when p_open then 'open_sessions' else 'close_sessions' end, 'release', 'sessions', null);
  if p_open and not was then
    -- Seekers who were waiting
    for m in select p.id from public.profiles p
              where p.onboarded and coalesce(p.container_status, '') <> 'approved' and coalesce(p.facilitator_status, '') <> 'approved'
                and not exists (select 1 from public.team_members t where t.user_id = p.id)
                and not exists (select 1 from public.notifications x where x.user_id = p.id and x.kind = 'doors_open') loop
      perform public.notify_member(m.id, 'doors_open', 'One-on-one sessions are open on Xanadu ✦',
        'You can now book private sessions with personally reviewed guides: bodywork, guidance, private classes and more.',
        '/sessions', true);
      n := n + 1;
    end loop;
    -- Facilitators whose sessions were waiting to go live
    for m in select distinct s.owner_id as id from public.services s
               join public.profiles p on p.id = s.owner_id
              where s.status = 'live' and p.facilitator_status = 'approved'
                and not exists (select 1 from public.notifications x where x.user_id = s.owner_id and x.kind = 'sessions_live') loop
      perform public.notify_member(m.id, 'sessions_live', 'Your sessions are live on Xanadu ✨',
        'Seekers can now find your one-on-one sessions and tap “I’m interested”. We’ll let you know each time someone does.',
        '/facilitator/sessions', true);
      g := g + 1;
    end loop;
  end if;
  return jsonb_build_object('seekers_open', p_open, 'notified', n, 'facilitators_notified', g);
end $$;
