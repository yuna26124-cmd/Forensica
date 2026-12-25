-- Checks that go beyond "may this role edit this table". The demo runs the same ones in src/lib/rules.ts.
-- They are skipped when no one is signed in (setup from the SQL editor) and for clean-up that the
-- database does itself after a delete (pg_trigger_depth() > 1).

create function private.me(p_team uuid) returns public.members language sql stable security definer set search_path = '' as
$$ select * from public.members where team_id = p_team and user_id = (select auth.uid()) and status <> 'alumni' $$;
create function private.can(p_team uuid, cap text) returns boolean language sql stable security definer set search_path = '' as
$$ select p_team in (select private.teams_with(cap)) $$;
create function private.skip() returns boolean language sql stable set search_path = '' as
$$ select auth.uid() is null or pg_trigger_depth() > 1 $$;
revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;

-- A row can never change its id or move to another team.
create function private.keep_identity() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.id <> old.id or new.team_id <> old.team_id then raise exception 'A record can’t move to another team.'; end if;
  return new;
end $$;
do $$ declare t text; begin
  for t in select c.table_name from information_schema.columns c where c.table_schema = 'public' and c.column_name = 'team_id'
  loop execute format('create trigger a_keep_identity before update on public.%I for each row execute function private.keep_identity()', t); end loop;
end $$;

create function private.check_team() returns trigger language plpgsql set search_path = '' as $$
begin
  if private.skip() then return new; end if;
  if new.id <> old.id or new.slug <> old.slug then raise exception 'The team’s web address can’t be changed here.'; end if;
  if new.school_approval_on is distinct from old.school_approval_on and not private.can(old.id, 'approve') then raise exception 'Only the faculty advisor can record school approval.'; end if;
  return new;
end $$;
create trigger b_check before update on public.teams for each row execute function private.check_team();

create function private.check_member() returns trigger language plpgsql set search_path = '' as $$
declare me uuid; approver boolean; role_change boolean;
begin
  if tg_op = 'DELETE' then
    if private.skip() then return old; end if;
    if old.id = (private.me(old.team_id)).id then raise exception 'You can’t remove your own record.'; end if;
    return old;
  end if;
  if private.skip() then return new; end if;
  -- claim_invite() in 0004 is the one place that may link a sign-in.
  if tg_op = 'UPDATE' and current_setting('forensica.claiming', true) = 'yes' and current_user not in ('authenticated', 'anon') then return new; end if;
  me := (private.me(new.team_id)).id; approver := private.can(new.team_id, 'approve');
  role_change := case when tg_op = 'INSERT' then new.role <> 'member' else new.role <> old.role end;
  if role_change then
    if not private.can(new.team_id, 'roles.assign') then raise exception 'Only the advisor or president can assign roles.'; end if;
    if (new.role = 'advisor' or (tg_op = 'UPDATE' and old.role = 'advisor')) and not approver then raise exception 'Only a faculty advisor can add or change an advisor.'; end if;
    if tg_op = 'UPDATE' and new.id = me then raise exception 'You can’t change your own role. Ask another advisor or the president.'; end if;
  end if;
  if tg_op = 'INSERT' then
    if new.user_id is not null then raise exception 'Sign-in links are set by invite codes only.'; end if;
    return new;
  end if;
  if old.role = 'advisor' and not approver then raise exception 'Only a faculty advisor can change an advisor’s record.'; end if;
  if new.user_id is distinct from old.user_id then raise exception 'Sign-in links are set by invite codes only.'; end if;
  if not private.can(new.team_id, 'members.manage') and (new.name, new.grad_year, new.status, new.joined_on) is distinct from (old.name, old.grad_year, old.status, old.joined_on) then
    raise exception 'You can change your own events and experience. Ask the secretary for anything else.';
  end if;
  return new;
end $$;
create trigger b_check before insert or update or delete on public.members for each row execute function private.check_member();

create function private.check_tournament() returns trigger language plpgsql set search_path = '' as $$
declare was boolean := false;
begin
  if private.skip() then return new; end if;
  if tg_op = 'UPDATE' then was := old.approved; end if;
  if new.approved <> was and not private.can(new.team_id, 'approve') then raise exception 'Only the faculty advisor can approve a tournament.'; end if;
  if new.status <> 'planning' and not new.approved then raise exception 'The faculty advisor has to approve this tournament before sign-ups open.'; end if;
  return new;
end $$;
create trigger b_check before insert or update on public.tournaments for each row execute function private.check_tournament();

create function private.check_entry() returns trigger language plpgsql security definer set search_path = '' as $$
declare t public.tournaments; spot public.tournament_events; who uuid; n int; person text; moved boolean;
begin
  if private.skip() then return new; end if;
  -- Locking the tournament makes two people confirming at once wait their turn, so it can't be overfilled.
  select * into t from public.tournaments where id = new.tournament_id and team_id = new.team_id for update;
  select * into spot from public.tournament_events where tournament_id = new.tournament_id and event_id = new.event_id;
  if t.id is null or spot.id is null then raise exception 'That event isn’t offered at this tournament.'; end if;
  if not private.can(new.team_id, 'tournaments.manage') then
    if t.status <> 'open' then raise exception 'Sign-ups aren’t open for this tournament.'; end if;
    -- The deadline runs to the end of the day in the slowest U.S. time zone.
    if t.registration_deadline < (now() at time zone 'Pacific/Honolulu')::date then raise exception 'The sign-up deadline has passed. Talk to the tournament coordinator.'; end if;
  end if;
  moved := true;
  if tg_op = 'UPDATE' then moved := (new.status, new.event_id, new.member_id, new.partner_id) is distinct from (old.status, old.event_id, old.member_id, old.partner_id); end if;
  if new.status = 'confirmed' and moved then
    select count(*) into n from public.entries where tournament_id = t.id and status = 'confirmed' and id <> new.id;
    if n >= t.max_entries then raise exception 'All % entries are taken. Put this one on the waitlist.', t.max_entries; end if;
    foreach who in array array_remove(array[new.member_id, new.partner_id], null) loop
      select name into person from public.members where id = who and team_id = new.team_id;
      select count(*) into n from public.entries where tournament_id = t.id and status = 'confirmed' and id <> new.id and who in (member_id, partner_id);
      if n >= t.max_events then raise exception '% already has % confirmed events, the limit here.', person, n; end if;
      if spot.pattern <> '' and exists (select 1 from public.entries e join public.tournament_events x on x.tournament_id = e.tournament_id and x.event_id = e.event_id
        where e.tournament_id = t.id and e.status = 'confirmed' and e.id <> new.id and who in (e.member_id, e.partner_id) and x.pattern = spot.pattern)
      then raise exception '% is already confirmed for another event in Pattern %, which runs at the same time.', person, spot.pattern; end if;
    end loop;
  end if;
  return new;
end $$;
create trigger b_check before insert or update on public.entries for each row execute function private.check_entry();

create function private.add_travelers() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('requested', 'confirmed') then
    insert into public.participants (team_id, tournament_id, member_id)
      select new.team_id, new.tournament_id, who from unnest(array_remove(array[new.member_id, new.partner_id], null)) who
      on conflict (tournament_id, member_id) do nothing;
  end if;
  return null;
end $$;
create trigger c_travelers after insert or update on public.entries for each row execute function private.add_travelers();

create function private.check_participant() returns trigger language plpgsql set search_path = '' as $$
begin
  if private.skip() or private.can(new.team_id, 'tournaments.manage') then return new; end if;
  if (new.tournament_id, new.member_id, new.permission, new.attended) is distinct from (old.tournament_id, old.member_id, old.permission, old.attended) then raise exception 'You can only change how you’re getting there.'; end if;
  return new;
end $$;
create trigger b_check before update on public.participants for each row execute function private.check_participant();

create function private.check_dues() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status <> 'waived' then new.status := case when new.paid >= new.amount then 'paid' when new.paid > 0 then 'partial' else 'unpaid' end; end if;
  return new;
end $$;
create trigger b_check before insert or update on public.dues for each row execute function private.check_dues();

create function private.check_reimbursement() returns trigger language plpgsql set search_path = '' as $$
begin
  if private.skip() then return new; end if;
  if (new.member_id, new.amount, new.description, new.requested_on, new.tournament_id) is distinct from (old.member_id, old.amount, old.description, old.requested_on, old.tournament_id) then raise exception 'A submitted request can’t be edited. Ask for a new one.'; end if;
  if new.status in ('approved', 'denied') then
    if not private.can(new.team_id, 'approve') then raise exception 'Only the faculty advisor can approve or deny a reimbursement.'; end if;
    if new.member_id = (private.me(new.team_id)).id then raise exception 'You can’t approve your own reimbursement.'; end if;
  end if;
  if new.status = 'paid' and old.status <> 'approved' then raise exception 'It has to be approved before it can be marked paid.'; end if;
  return new;
end $$;
create trigger b_check before update on public.reimbursements for each row execute function private.check_reimbursement();

create function private.check_fundraiser() returns trigger language plpgsql set search_path = '' as $$
declare was boolean := false;
begin
  if private.skip() then return new; end if;
  if tg_op = 'INSERT' then new.raised := 0; else was := old.approved; if new.raised <> old.raised then raise exception 'The total raised comes from recorded income.'; end if; end if;
  if new.approved <> was and not private.can(new.team_id, 'approve') then raise exception 'Only the faculty advisor can approve a fundraiser.'; end if;
  if new.status <> 'idea' and not new.approved then raise exception 'The faculty advisor has to approve this fundraiser before it starts.'; end if;
  return new;
end $$;
create trigger b_check before insert or update on public.fundraisers for each row execute function private.check_fundraiser();

create function private.add_up_fundraiser() returns trigger language plpgsql security definer set search_path = '' as $$
declare f uuid;
begin
  foreach f in array array_remove(array[case when tg_op <> 'DELETE' then new.fundraiser_id end, case when tg_op <> 'INSERT' then old.fundraiser_id end], null) loop
    update public.fundraisers set raised = (select coalesce(sum(amount), 0) from public.transactions where fundraiser_id = f and kind = 'income') where id = f;
  end loop;
  return null;
end $$;
create trigger c_total after insert or update or delete on public.transactions for each row execute function private.add_up_fundraiser();

create function private.check_task() returns trigger language plpgsql set search_path = '' as $$
begin
  if private.skip() or private.can(new.team_id, 'officers.view') then return new; end if;
  if (new.title, new.detail, new.assignee_id, new.due_on, new.area, new.priority, new.created_at) is distinct from (old.title, old.detail, old.assignee_id, old.due_on, old.area, old.priority, old.created_at) then raise exception 'You can only update the status of your own tasks.'; end if;
  return new;
end $$;
create trigger b_check before update on public.tasks for each row execute function private.check_task();

create function private.check_announcement() returns trigger language plpgsql set search_path = '' as $$
begin
  if not private.skip() then new.author_id := (private.me(new.team_id)).id; end if;
  return new;
end $$;
create trigger b_check before insert on public.announcements for each row execute function private.check_announcement();

create function private.check_achievement() returns trigger language plpgsql set search_path = '' as $$
begin
  if private.skip() or private.can(new.team_id, 'approve') then return new; end if;
  if tg_op = 'INSERT' then new.approved := false;
  elsif (new.title, new.detail) is distinct from (old.title, old.detail) then new.approved := false;
  elsif new.approved and not old.approved then raise exception 'Only the faculty advisor can approve public content.';
  end if;
  return new;
end $$;
create trigger b_check before insert or update on public.achievements for each row execute function private.check_achievement();

create function private.check_site() returns trigger language plpgsql set search_path = '' as $$
declare was public.sites;
begin
  if private.skip() or private.can(new.team_id, 'approve') then return new; end if;
  if tg_op = 'UPDATE' then was := old; end if;
  if new.contact is distinct from coalesce(was.contact, '') then new.contact_approved := false; end if;
  if (new.published and not coalesce(was.published, false)) or (new.contact_approved and not coalesce(was.contact_approved, false)) or (new.form_open and not coalesce(was.form_open, false))
  then raise exception 'Only the faculty advisor can publish the site, its contact details or its form.'; end if;
  return new;
end $$;
create trigger b_check before insert or update on public.sites for each row execute function private.check_site();

-- Mock tournament rosters are lists, which foreign keys can't tidy up.
create function private.leave_mocks() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.mocks set entrant_ids = array_remove(entrant_ids, old.id) where team_id = old.team_id and old.id = any (entrant_ids);
  return null;
end $$;
create trigger c_mocks after delete on public.members for each row execute function private.leave_mocks();

-- The audit log. Nobody can write to it or change it through the API.
create function private.audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end; n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  r jsonb := coalesce(n, o); t uuid; who text; label text; diff text;
begin
  t := case when tg_table_name = 'teams' then (r->>'id')::uuid else (r->>'team_id')::uuid end;
  if auth.uid() is null or pg_trigger_depth() > 1 or not exists (select 1 from public.teams where id = t) then return null; end if;
  who := coalesce((private.me(t)).name, 'Unknown');
  label := left(coalesce(r->>'name', r->>'title', r->>'description', 'record'), 80);
  if tg_op = 'UPDATE' then
    select string_agg(k.key || ': ' || left(coalesce(o->>k.key, 'empty'), 60) || ' to ' || left(coalesce(k.value #>> '{}', 'empty'), 60), '; ') into diff from jsonb_each(n) k where k.value is distinct from o->k.key;
    if diff is null then return null; end if;
    label := label || ' (' || diff || ')';
  end if;
  if tg_table_name = 'members' and tg_op = 'DELETE' then
    -- A removed member's name comes out of the log too.
    update public.audit_log set summary = replace(summary, old.name, 'Former member'), actor = case when actor = old.name then 'Former member' else actor end where team_id = t and (actor = old.name or strpos(summary, old.name) > 0);
    label := 'Former member';
  end if;
  insert into public.audit_log (team_id, actor, action, table_name, summary) values (t, who, lower(tg_op), tg_table_name, label);
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['teams','members','dues','transactions','reimbursements','tournaments','fundraisers','sites'] loop
    execute format('create trigger z_audit after insert or update or delete on public.%I for each row execute function private.audit()', t); end loop;
end $$;

revoke all on all functions in schema private from public;
