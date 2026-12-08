-- Website Seeker sign-up asks what they're seeking (the app's alignment types), in their own words,
-- where they live and a little about them. Email sign-ups carry these in auth metadata ("xanadu_join"),
-- copied onto the new profile here; Google sign-ups are written by the website after they return.
-- Additive: create or replace only. The app's setup opens prefilled with these answers.

create or replace function public.handle_new_user()
 returns trigger language plpgsql security definer set search_path to '' as $function$
declare
  r text := coalesce(new.raw_user_meta_data->>'role', 'seeker');
  j jsonb := case when jsonb_typeof(new.raw_user_meta_data->'xanadu_join') = 'object' then new.raw_user_meta_data->'xanadu_join' else '{}'::jsonb end;
  v_prefs text[] := '{}';
  v_life text[] := '{}';
begin
  if r not in ('seeker','container','facilitator') then r := 'seeker'; end if;
  if r = 'seeker' and j <> '{}'::jsonb then
    if jsonb_typeof(j->'prefs') = 'array' then
      select coalesce(array_agg(left(x, 60)), '{}') into v_prefs
        from (select jsonb_array_elements_text(j->'prefs') x limit 40) t where length(trim(x)) > 0;
    end if;
    if jsonb_typeof(j->'lifestyle') = 'array' then
      select coalesce(array_agg(left(x, 60)), '{}') into v_life
        from (select jsonb_array_elements_text(j->'lifestyle') x limit 12) t where length(trim(x)) > 0;
    end if;
  end if;
  insert into public.profiles (id, role, status, name, container_status, facilitator_status, prefs, lifestyle, seeking, region, about)
  values (new.id, r, case when r = 'seeker' then 'active' else 'pending' end,
          coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
          case when r = 'container' then 'pending' end, case when r = 'facilitator' then 'pending' end,
          v_prefs, v_life,
          case when r = 'seeker' then left(coalesce(j->>'seeking', ''), 2000) else '' end,
          case when r = 'seeker' then left(coalesce(j->>'region', ''), 120) else '' end,
          case when r = 'seeker' then left(coalesce(j->>'about', ''), 1500) else '' end)
  on conflict (id) do nothing;
  if r = 'seeker' then
    insert into public.messages (user_id, from_team, body) values
      (new.id, true, 'Welcome to Xanadu. We''re so glad you''re one of our founding Seekers.'),
      (new.id, true, 'When you request a spot on an experience, we''ll reply right here with next steps.'),
      (new.id, true, 'Questions? Reply here anytime, or write to networkxanadu@gmail.com.');
  else
    insert into public.messages (user_id, from_team, body) values
      (new.id, true, 'Welcome to Xanadu. We''re so glad you''re one of our founding members.'),
      (new.id, true, 'Here''s how it works: as spaces and facilitators join, we''ll introduce you to the ones aligned with your work. Every intro lands right here in your inbox.'),
      (new.id, true, 'Questions? Reply here anytime, or write to networkxanadu@gmail.com.');
  end if;
  return new;
end $function$;

-- Google sign-ups: the website fills in only what's still empty on their own profile, right after they return.
create or replace function public.seeker_join_answers(p jsonb)
 returns void language plpgsql security definer set search_path to '' as $function$
declare v_prefs text[] := '{}'; v_life text[] := '{}';
begin
  if auth.uid() is null or jsonb_typeof(p) <> 'object' then return; end if;
  if jsonb_typeof(p->'prefs') = 'array' then
    select coalesce(array_agg(left(x, 60)), '{}') into v_prefs from (select jsonb_array_elements_text(p->'prefs') x limit 40) t where length(trim(x)) > 0;
  end if;
  if jsonb_typeof(p->'lifestyle') = 'array' then
    select coalesce(array_agg(left(x, 60)), '{}') into v_life from (select jsonb_array_elements_text(p->'lifestyle') x limit 12) t where length(trim(x)) > 0;
  end if;
  update public.profiles set
    prefs = case when coalesce(array_length(prefs, 1), 0) = 0 then v_prefs else prefs end,
    lifestyle = case when coalesce(array_length(lifestyle, 1), 0) = 0 then v_life else lifestyle end,
    seeking = case when coalesce(seeking, '') = '' then left(coalesce(p->>'seeking', ''), 2000) else seeking end,
    region = case when coalesce(region, '') = '' then left(coalesce(p->>'region', ''), 120) else region end,
    about = case when coalesce(about, '') = '' then left(coalesce(p->>'about', ''), 1500) else about end
  where id = auth.uid() and role = 'seeker';
end $function$;
revoke all on function public.seeker_join_answers(jsonb) from public, anon;
grant execute on function public.seeker_join_answers(jsonb) to authenticated;

-- Console → Members: show a Seeker's alignment picks.
create or replace function public.team_member_extra(p_member uuid)
 returns json language plpgsql stable security definer set search_path to '' as $function$
declare r json;
begin
  perform public.team_require();
  select json_build_object('heard_from', p.heard_from, 'community_removed', p.community_removed,
           'reports_against', (select count(*) from public.reports r where r.reported = p.id),
           'prefs', p.prefs)
    into r from public.profiles p where p.id = p_member;
  return r;
end $function$;
