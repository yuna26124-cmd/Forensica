-- Actions that need more than a plain insert or update. Each one checks its own permissions.

create table private.invites (
  code_hash bytea primary key, team_id uuid not null, member_id uuid not null unique, expires_at timestamptz not null,
  foreign key (team_id, member_id) references public.members (team_id, id) on delete cascade
);
-- Only a fingerprint of the code is stored, so reading this table doesn't reveal any codes.
create function private.new_invite(p_member uuid) returns text language plpgsql security definer set search_path = '' as $$
declare code text := upper(left(replace(gen_random_uuid()::text, '-', ''), 10)); m public.members;
begin
  select * into strict m from public.members where id = p_member;
  insert into private.invites values (sha256(convert_to(code, 'UTF8')), m.team_id, m.id, now() + interval '14 days')
    on conflict (member_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at;
  return code;
end $$;

create function public.create_invite(p_member uuid) returns text language plpgsql security definer set search_path = '' as $$
declare m public.members; t public.teams;
begin
  select * into m from public.members where id = p_member and team_id in (select private.teams_with('members.manage'));
  if m.id is null then raise exception 'Your role doesn’t allow that change.'; end if;
  if m.user_id is not null then raise exception 'This person has already joined.'; end if;
  if m.role in ('advisor', 'president') and not private.can(m.team_id, 'approve') then raise exception 'Only a faculty advisor can invite an advisor or president.'; end if;
  if m.role <> 'member' and not private.can(m.team_id, 'roles.assign') then raise exception 'Only the advisor or president can invite an officer.'; end if;
  select * into t from public.teams where id = m.team_id;
  if m.role <> 'advisor' and t.school_approval_on is null then raise exception 'The faculty advisor has to record school approval before students can be invited.'; end if;
  return private.new_invite(p_member);
end $$;

create function public.claim_invite(p_code text) returns void language plpgsql security definer set search_path = '' as $$
declare i private.invites;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  delete from private.invites where code_hash = sha256(convert_to(upper(trim(p_code)), 'UTF8')) and expires_at > now() returning * into i;
  if i.member_id is null then raise exception 'That code isn’t valid. Ask for a new one.'; end if;
  if exists (select 1 from public.members where team_id = i.team_id and user_id = auth.uid()) then raise exception 'You’re already on this team.'; end if;
  -- Runs inside this function only, so nobody can set a sign-in link any other way.
  perform set_config('forensica.claiming', 'yes', true);
  update public.members set user_id = auth.uid() where id = i.member_id and user_id is null;
  perform set_config('forensica.claiming', '', true);
end $$;

create function public.check_in(p_code text) returns text language plpgsql security definer set search_path = '' as $$
declare c public.checkin_codes; m public.meetings; me public.members; mark text;
begin
  select * into c from public.checkin_codes where code = upper(trim(p_code)) and expires_at > now() and team_id in (select private.my_teams());
  if c.id is null then raise exception 'That code isn’t valid any more. Ask the officer for the current one.'; end if;
  select * into m from public.meetings where id = c.meeting_id;
  me := private.me(c.team_id);
  mark := case when now() > m.starts_at + interval '10 minutes' and now() < m.ends_at then 'late' else 'present' end;
  insert into public.attendance as a (team_id, meeting_id, member_id, status) values (c.team_id, m.id, me.id, mark)
    on conflict (meeting_id, member_id) do update set status = excluded.status where a.status not in ('present', 'late');
  return m.title;
end $$;

-- The only two things a visitor who isn't signed in can do.
create function public.public_site(p_slug text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'team', jsonb_build_object('name', t.name, 'school', t.school, 'city', t.city, 'state', t.state, 'slug', t.slug),
    'site', jsonb_build_object('published', true, 'headline', s.headline, 'about', s.about, 'recruiting', s.recruiting, 'contact', case when s.contact_approved then s.contact else '' end, 'form_open', s.form_open and t.school_approval_on is not null, 'faqs', s.faqs),
    'achievements', (select coalesce(jsonb_agg(jsonb_build_object('title', a.title, 'detail', a.detail, 'achieved_on', a.achieved_on) order by a.achieved_on desc), '[]') from public.achievements a where a.team_id = t.id and a.approved),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('name', e.name, 'category', e.category, 'description', e.description) order by e.sort), '[]') from public.events e where e.team_id = t.id and e.active))
  from public.teams t join public.sites s on s.team_id = t.id where t.slug = p_slug and s.published
$$;
create function public.submit_interest(p_slug text, p_first_name text, p_grade int, p_interests text[]) returns void language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  select teams.id into t from public.teams join public.sites on sites.team_id = teams.id where slug = p_slug and published and form_open and school_approval_on is not null;
  if t is null then raise exception 'The form is closed right now.'; end if;
  if length(trim(p_first_name)) not between 1 and 40 or p_first_name ~ '[@0-9]' then raise exception 'Please enter a first name only.'; end if;
  if (select count(*) from public.interests where team_id = t and created_at > now() - interval '1 day') >= 50 then raise exception 'The form is busy. Please try again tomorrow.'; end if;
  insert into public.interests (team_id, first_name, grade, interests)
    values (t, trim(p_first_name), p_grade, array(select name from public.events where team_id = t and active and name = any (p_interests) order by sort));
end $$;

-- Adds a school. Run it from the Supabase SQL editor; people using the app can't call it.
create function public.create_team(p_name text, p_school text, p_city text, p_slug text, p_season text, p_advisor text) returns text language plpgsql security definer set search_path = '' as $$
declare t uuid; m uuid;
begin
  insert into public.teams (name, school, city, slug, season) values (p_name, p_school, p_city, p_slug, p_season) returning id into t;
  insert into public.events (team_id, name, abbr, category, entry_size, segments, prep_seconds, grace_seconds, description, sort)
    select t, spec->>'name', spec->>'abbr', spec->>'category', (spec->>'entry_size')::int, spec->'segments', (spec->>'prep_seconds')::int, (spec->>'grace_seconds')::int, spec->>'description', sort from private.default_events;
  insert into public.members (team_id, name, role) values (t, p_advisor, 'advisor') returning id into m;
  return private.new_invite(m);
end $$;

revoke all on all functions in schema private from public, authenticated;
grant execute on function private.my_teams(), private.my_members(), private.teams_with(text), private.can(uuid, text), private.me(uuid), private.skip() to authenticated;
revoke all on function public.create_invite(uuid), public.claim_invite(text), public.check_in(text), public.public_site(text), public.submit_interest(text, text, int, text[]), public.create_team(text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.create_invite(uuid), public.claim_invite(text), public.check_in(text) to authenticated;
grant execute on function public.public_site(text), public.submit_interest(text, text, int, text[]) to anon, authenticated;
