-- Flagged = no chatting (Xan, Dec 8, 2026). When a member is reported, they can't send member messages until the
-- team reviews the report. They're told in their Xanadu team chat (which stays open so they can reply to the team).
-- Console → Safety: Dismiss or Warn lifts the hold (once no other report on them is open); Remove keeps it.

create table if not exists public.chat_holds (
  user_id uuid primary key references auth.users on delete cascade,
  report_id uuid references public.reports on delete set null,
  held_at timestamptz not null default now()
);
alter table public.chat_holds enable row level security;
drop policy if exists "chat_holds: see my own" on public.chat_holds;
create policy "chat_holds: see my own" on public.chat_holds for select using (user_id = (select auth.uid()) or (select public.is_team()));

create or replace function public.chat_held(u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.chat_holds h where h.user_id = u)
$$;

create or replace function public.hold_chat_on_report() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_new boolean;
begin
  if new.reported is null or new.reported = new.reporter then return new; end if;
  v_new := not exists (select 1 from public.chat_holds where user_id = new.reported);
  insert into public.chat_holds (user_id, report_id) values (new.reported, new.id)
    on conflict (user_id) do update set report_id = excluded.report_id;
  if v_new then
    insert into public.messages (user_id, from_team, body) values (new.reported, true,
      'Your account has been flagged for inappropriate behavior. We''ll review it and let you know our verdict. Until then, you can''t send messages to other members.');
  end if;
  return new;
end $$;
drop trigger if exists hold_chat_on_report on public.reports;
create trigger hold_chat_on_report after insert on public.reports for each row execute function public.hold_chat_on_report();

-- no sending while held (member conversations and Community chats; the team chat stays open)
drop policy if exists "thread_messages: not on hold" on public.thread_messages;
create policy "thread_messages: not on hold" on public.thread_messages as restrictive for insert with check (not public.chat_held((select auth.uid())));
drop policy if exists "direct_messages: not on hold" on public.direct_messages;
create policy "direct_messages: not on hold" on public.direct_messages as restrictive for insert with check (not public.chat_held((select auth.uid())));

-- the hold lifts when the team dismisses or warns (and nothing else is open against them)
create or replace function public.team_resolve_report(p_report uuid, p_action text, p_message text default '')
returns void language plpgsql security definer set search_path = '' as $function$
declare v_reported uuid; v_name text; v_was_held boolean;
begin
  perform public.team_require();
  select reported into v_reported from public.reports where id = p_report;
  if v_reported is null then raise exception 'report not found'; end if;
  if p_action not in ('dismiss', 'warn', 'remove') then raise exception 'unknown action %', p_action; end if;
  select name into v_name from public.profiles where id = v_reported;
  if p_action = 'remove' then
    update public.profiles set community_removed = true, community_visible = false where id = v_reported;
  end if;
  if p_action in ('warn', 'remove') and coalesce(trim(p_message), '') <> '' then
    insert into public.messages (user_id, from_team, body) values (v_reported, true, trim(p_message));
  end if;
  perform public.team_log(case p_action when 'dismiss' then 'report_dismissed' when 'warn' then 'report_warned' else 'report_removed_from_community' end,
    'report', p_report::text, coalesce(nullif(v_name, ''), 'Unnamed'));
  if p_action = 'remove' then
    perform public.team_log('removed_from_community', 'profile', v_reported::text, coalesce(nullif(v_name, ''), 'Unnamed'));
  end if;
  if p_action in ('dismiss', 'warn') and not exists (
      select 1 from public.reports r where r.reported = v_reported and r.id <> p_report and not exists (
        select 1 from public.team_actions a where a.target_kind = 'report' and a.target_id = r.id::text and a.action like 'report_%')) then
    delete from public.chat_holds where user_id = v_reported returning true into v_was_held;
    if coalesce(v_was_held, false) then
      insert into public.messages (user_id, from_team, body) values (v_reported, true,
        'Thank you for your patience. We''ve reviewed the report and you can message other members again.');
    end if;
  end if;
end $function$;
