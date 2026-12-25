-- Made by `npm run generate` from src/lib/access.ts. Don't edit this file by hand.

create schema if not exists private;
grant usage on schema private to authenticated;

create table private.role_capabilities (role text not null, capability text not null, primary key (role, capability));
insert into private.role_capabilities values
  ('advisor', 'team.manage'),
  ('president', 'team.manage'),
  ('advisor', 'roles.assign'),
  ('president', 'roles.assign'),
  ('advisor', 'members.manage'),
  ('president', 'members.manage'),
  ('vice_president', 'members.manage'),
  ('secretary', 'members.manage'),
  ('advisor', 'development.view'),
  ('president', 'development.view'),
  ('vice_president', 'development.view'),
  ('advisor', 'tournaments.manage'),
  ('president', 'tournaments.manage'),
  ('vice_president', 'tournaments.manage'),
  ('tournament_coordinator', 'tournaments.manage'),
  ('advisor', 'attendance.manage'),
  ('president', 'attendance.manage'),
  ('vice_president', 'attendance.manage'),
  ('secretary', 'attendance.manage'),
  ('tournament_coordinator', 'attendance.manage'),
  ('advisor', 'meetings.manage'),
  ('president', 'meetings.manage'),
  ('vice_president', 'meetings.manage'),
  ('secretary', 'meetings.manage'),
  ('advisor', 'announcements.manage'),
  ('president', 'announcements.manage'),
  ('vice_president', 'announcements.manage'),
  ('secretary', 'announcements.manage'),
  ('communications_officer', 'announcements.manage'),
  ('advisor', 'training.manage'),
  ('president', 'training.manage'),
  ('vice_president', 'training.manage'),
  ('tournament_coordinator', 'training.manage'),
  ('advisor', 'officers.view'),
  ('president', 'officers.view'),
  ('vice_president', 'officers.view'),
  ('secretary', 'officers.view'),
  ('treasurer', 'officers.view'),
  ('tournament_coordinator', 'officers.view'),
  ('fundraising_officer', 'officers.view'),
  ('communications_officer', 'officers.view'),
  ('advisor', 'documents.manage'),
  ('president', 'documents.manage'),
  ('vice_president', 'documents.manage'),
  ('secretary', 'documents.manage'),
  ('advisor', 'finance.view'),
  ('president', 'finance.view'),
  ('treasurer', 'finance.view'),
  ('advisor', 'finance.manage'),
  ('treasurer', 'finance.manage'),
  ('advisor', 'fundraising.manage'),
  ('president', 'fundraising.manage'),
  ('treasurer', 'fundraising.manage'),
  ('fundraising_officer', 'fundraising.manage'),
  ('advisor', 'site.edit'),
  ('president', 'site.edit'),
  ('communications_officer', 'site.edit'),
  ('advisor', 'approve'),
  ('advisor', 'audit.view');

-- These run as the database owner so that checking a rule doesn't trigger the rules again.
create function private.my_teams() returns setof uuid language sql stable security definer set search_path = '' as
$$ select team_id from public.members where user_id = (select auth.uid()) and status <> 'alumni' $$;
create function private.my_members() returns setof uuid language sql stable security definer set search_path = '' as
$$ select id from public.members where user_id = (select auth.uid()) and status <> 'alumni' $$;
create function private.teams_with(cap text) returns setof uuid language sql stable security definer set search_path = '' as
$$ select m.team_id from public.members m join private.role_capabilities r on r.role = m.role
   where m.user_id = (select auth.uid()) and m.status <> 'alumni' and r.capability = cap $$;
revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;

-- Nobody reaches a table without signing in.
revoke all on all tables in schema public from anon, public;
grant select, insert, update, delete on all tables in schema public to authenticated;

alter table public.teams enable row level security;
create policy "teams select" on public.teams for select to authenticated using (id in (select private.my_teams()));
create policy "teams update" on public.teams for update to authenticated using (id in (select private.teams_with('team.manage'))) with check (id in (select private.teams_with('team.manage')));

alter table public.members enable row level security;
create policy "members select" on public.members for select to authenticated using (
    (team_id in (select private.my_teams())));
create policy "members insert" on public.members for insert to authenticated with check (
    (team_id in (select private.teams_with('members.manage'))));
create policy "members update" on public.members for update to authenticated using (
    (team_id in (select private.teams_with('members.manage')))
    or (id in (select private.my_members())))
  with check (
    (team_id in (select private.teams_with('members.manage')))
    or (id in (select private.my_members())));
create policy "members delete" on public.members for delete to authenticated using (
    (team_id in (select private.teams_with('approve'))));

alter table public.events enable row level security;
create policy "events select" on public.events for select to authenticated using (
    (team_id in (select private.my_teams())));
create policy "events insert" on public.events for insert to authenticated with check (
    (team_id in (select private.teams_with('tournaments.manage'))));
create policy "events update" on public.events for update to authenticated using (
    (team_id in (select private.teams_with('tournaments.manage'))))
  with check (
    (team_id in (select private.teams_with('tournaments.manage'))));
create policy "events delete" on public.events for delete to authenticated using (
    (team_id in (select private.teams_with('tournaments.manage'))));

alter table public.goals enable row level security;
create policy "goals select" on public.goals for select to authenticated using (
    (member_id in (select private.my_members()))
    or (team_id in (select private.teams_with('development.view'))));
create policy "goals insert" on public.goals for insert to authenticated with check (
    (member_id in (select private.my_members()))
    or (team_id in (select private.teams_with('development.view'))));
create policy "goals update" on public.goals for update to authenticated using (
    (member_id in (select private.my_members()))
    or (team_id in (select private.teams_with('development.view'))))
  with check (
    (member_id in (select private.my_members()))
    or (team_id in (select private.teams_with('development.view'))));
create policy "goals delete" on public.goals for delete to authenticated using (
    (member_id in (select private.my_members()))
    or (team_id in (select private.teams_with('development.view'))));

alter table public.skill_ratings enable row level security;
create policy "skill_ratings select" on public.skill_ratings for select to authenticated using (
    (member_id in (select private.my_members()))
    or (team_id in (select private.teams_with('development.view'))));
create policy "skill_ratings insert" on public.skill_ratings for insert to authenticated with check (
    (member_id in (select private.my_members()))
    or (team_id in (select private.teams_with('development.view'))));
create policy "skill_ratings update" on public.skill_ratings for update to authenticated using (
    (team_id in (select private.teams_with('development.view'))))
  with check (
    (team_id in (select private.teams_with('development.view'))));
create policy "skill_ratings delete" on public.skill_ratings for delete to authenticated using (
    (team_id in (select private.teams_with('development.view'))));

alter table public.tournaments enable row level security;
create policy "tournaments select" on public.tournaments for select to authenticated using (
    (team_id in (select private.my_teams())));
create policy "tournaments insert" on public.tournaments for insert to authenticated with check (
    (team_id in (select private.teams_with('tournaments.manage'))));
create policy "tournaments update" on public.tournaments for update to authenticated using (
    (team_id in (select private.teams_with('tournaments.manage'))))
  with check (
    (team_id in (select private.teams_with('tournaments.manage'))));
create policy "tournaments delete" on public.tournaments for delete to authenticated using (
    (team_id in (select private.teams_with('tournaments.manage'))));

alter table public.tournament_events enable row level security;
create policy "tournament_events select" on public.tournament_events for select to authenticated using (
    (team_id in (select private.my_teams())));
create policy "tournament_events insert" on public.tournament_events for insert to authenticated with check (
    (team_id in (select private.teams_with('tournaments.manage'))));
create policy "tournament_events update" on public.tournament_events for update to authenticated using (
    (team_id in (select private.teams_with('tournaments.manage'))))
  with check (
    (team_id in (select private.teams_with('tournaments.manage'))));
create policy "tournament_events delete" on public.tournament_events for delete to authenticated using (
    (team_id in (select private.teams_with('tournaments.manage'))));

alter table public.entries enable row level security;
create policy "entries select" on public.entries for select to authenticated using (
    (team_id in (select private.my_teams())));
create policy "entries insert" on public.entries for insert to authenticated with check (
    (team_id in (select private.teams_with('tournaments.manage')))
    or (member_id in (select private.my_members()) and status = 'requested'));
create policy "entries update" on public.entries for update to authenticated using (
    (team_id in (select private.teams_with('tournaments.manage'))))
  with check (
    (team_id in (select private.teams_with('tournaments.manage'))));
create policy "entries delete" on public.entries for delete to authenticated using (
    (team_id in (select private.teams_with('tournaments.manage')))
    or (member_id in (select private.my_members()) and status = 'requested')
    or (member_id in (select private.my_members()) and status = 'waitlisted'));

alter table public.participants enable row level security;
create policy "participants select" on public.participants for select to authenticated using (
    (member_id in (select private.my_members()))
    or (team_id in (select private.teams_with('tournaments.manage'))));
create policy "participants insert" on public.participants for insert to authenticated with check (
    (team_id in (select private.teams_with('tournaments.manage'))));
create policy "participants update" on public.participants for update to authenticated using (
    (team_id in (select private.teams_with('tournaments.manage')))
    or (member_id in (select private.my_members())))
  with check (
    (team_id in (select private.teams_with('tournaments.manage')))
    or (member_id in (select private.my_members())));
create policy "participants delete" on public.participants for delete to authenticated using (
    (team_id in (select private.teams_with('tournaments.manage'))));

alter table public.judges enable row level security;
create policy "judges select" on public.judges for select to authenticated using (
    (team_id in (select private.teams_with('tournaments.manage'))));
create policy "judges insert" on public.judges for insert to authenticated with check (
    (team_id in (select private.teams_with('tournaments.manage'))));
create policy "judges update" on public.judges for update to authenticated using (
    (team_id in (select private.teams_with('tournaments.manage'))))
  with check (
    (team_id in (select private.teams_with('tournaments.manage'))));
create policy "judges delete" on public.judges for delete to authenticated using (
    (team_id in (select private.teams_with('tournaments.manage'))));

alter table public.results enable row level security;
create policy "results select" on public.results for select to authenticated using (
    (team_id in (select private.my_teams())));
create policy "results insert" on public.results for insert to authenticated with check (
    (team_id in (select private.teams_with('tournaments.manage'))));
create policy "results update" on public.results for update to authenticated using (
    (team_id in (select private.teams_with('tournaments.manage'))))
  with check (
    (team_id in (select private.teams_with('tournaments.manage'))));
create policy "results delete" on public.results for delete to authenticated using (
    (team_id in (select private.teams_with('tournaments.manage'))));

alter table public.meetings enable row level security;
create policy "meetings select" on public.meetings for select to authenticated using (
    (team_id in (select private.my_teams()) and audience = 'team')
    or (team_id in (select private.teams_with('officers.view'))));
create policy "meetings insert" on public.meetings for insert to authenticated with check (
    (team_id in (select private.teams_with('meetings.manage'))));
create policy "meetings update" on public.meetings for update to authenticated using (
    (team_id in (select private.teams_with('meetings.manage'))))
  with check (
    (team_id in (select private.teams_with('meetings.manage'))));
create policy "meetings delete" on public.meetings for delete to authenticated using (
    (team_id in (select private.teams_with('meetings.manage'))));

alter table public.checkin_codes enable row level security;
create policy "checkin_codes select" on public.checkin_codes for select to authenticated using (
    (team_id in (select private.teams_with('attendance.manage'))));
create policy "checkin_codes insert" on public.checkin_codes for insert to authenticated with check (
    (team_id in (select private.teams_with('attendance.manage'))));
create policy "checkin_codes update" on public.checkin_codes for update to authenticated using (
    (team_id in (select private.teams_with('attendance.manage'))))
  with check (
    (team_id in (select private.teams_with('attendance.manage'))));
create policy "checkin_codes delete" on public.checkin_codes for delete to authenticated using (
    (team_id in (select private.teams_with('attendance.manage'))));

alter table public.attendance enable row level security;
create policy "attendance select" on public.attendance for select to authenticated using (
    (member_id in (select private.my_members()))
    or (team_id in (select private.teams_with('attendance.manage'))));
create policy "attendance insert" on public.attendance for insert to authenticated with check (
    (team_id in (select private.teams_with('attendance.manage')))
    or (member_id in (select private.my_members()) and status = 'excuse_requested'));
create policy "attendance update" on public.attendance for update to authenticated using (
    (team_id in (select private.teams_with('attendance.manage'))))
  with check (
    (team_id in (select private.teams_with('attendance.manage'))));
create policy "attendance delete" on public.attendance for delete to authenticated using (
    (team_id in (select private.teams_with('attendance.manage'))));

alter table public.prep_items enable row level security;
create policy "prep_items select" on public.prep_items for select to authenticated using (
    (team_id in (select private.my_teams())));
create policy "prep_items insert" on public.prep_items for insert to authenticated with check (
    (team_id in (select private.teams_with('training.manage'))));
create policy "prep_items update" on public.prep_items for update to authenticated using (
    (team_id in (select private.teams_with('training.manage'))))
  with check (
    (team_id in (select private.teams_with('training.manage'))));
create policy "prep_items delete" on public.prep_items for delete to authenticated using (
    (team_id in (select private.teams_with('training.manage'))));

alter table public.prep_done enable row level security;
create policy "prep_done select" on public.prep_done for select to authenticated using (
    (member_id in (select private.my_members()))
    or (team_id in (select private.teams_with('training.manage'))));
create policy "prep_done insert" on public.prep_done for insert to authenticated with check (
    (member_id in (select private.my_members())));
create policy "prep_done update" on public.prep_done for update to authenticated using (
    (member_id in (select private.my_members())))
  with check (
    (member_id in (select private.my_members())));
create policy "prep_done delete" on public.prep_done for delete to authenticated using (
    (member_id in (select private.my_members())));

alter table public.practice_pairs enable row level security;
create policy "practice_pairs select" on public.practice_pairs for select to authenticated using (
    (team_id in (select private.my_teams())));
create policy "practice_pairs insert" on public.practice_pairs for insert to authenticated with check (
    (team_id in (select private.teams_with('training.manage'))));
create policy "practice_pairs update" on public.practice_pairs for update to authenticated using (
    (team_id in (select private.teams_with('training.manage'))))
  with check (
    (team_id in (select private.teams_with('training.manage'))));
create policy "practice_pairs delete" on public.practice_pairs for delete to authenticated using (
    (team_id in (select private.teams_with('training.manage'))));

alter table public.feedback enable row level security;
create policy "feedback select" on public.feedback for select to authenticated using (
    (member_id in (select private.my_members()))
    or (team_id in (select private.teams_with('development.view'))));
create policy "feedback insert" on public.feedback for insert to authenticated with check (
    (member_id in (select private.my_members()))
    or (team_id in (select private.teams_with('development.view'))));
create policy "feedback update" on public.feedback for update to authenticated using (
    (team_id in (select private.teams_with('development.view'))))
  with check (
    (team_id in (select private.teams_with('development.view'))));
create policy "feedback delete" on public.feedback for delete to authenticated using (
    (team_id in (select private.teams_with('development.view'))));

alter table public.mocks enable row level security;
create policy "mocks select" on public.mocks for select to authenticated using (
    (team_id in (select private.my_teams())));
create policy "mocks insert" on public.mocks for insert to authenticated with check (
    (team_id in (select private.teams_with('training.manage'))));
create policy "mocks update" on public.mocks for update to authenticated using (
    (team_id in (select private.teams_with('training.manage'))))
  with check (
    (team_id in (select private.teams_with('training.manage'))));
create policy "mocks delete" on public.mocks for delete to authenticated using (
    (team_id in (select private.teams_with('training.manage'))));

alter table public.mock_rounds enable row level security;
create policy "mock_rounds select" on public.mock_rounds for select to authenticated using (
    (team_id in (select private.my_teams())));
create policy "mock_rounds insert" on public.mock_rounds for insert to authenticated with check (
    (team_id in (select private.teams_with('training.manage'))));
create policy "mock_rounds update" on public.mock_rounds for update to authenticated using (
    (team_id in (select private.teams_with('training.manage'))))
  with check (
    (team_id in (select private.teams_with('training.manage'))));
create policy "mock_rounds delete" on public.mock_rounds for delete to authenticated using (
    (team_id in (select private.teams_with('training.manage'))));

alter table public.resources enable row level security;
create policy "resources select" on public.resources for select to authenticated using (
    (team_id in (select private.my_teams())));
create policy "resources insert" on public.resources for insert to authenticated with check (
    (team_id in (select private.teams_with('training.manage'))));
create policy "resources update" on public.resources for update to authenticated using (
    (team_id in (select private.teams_with('training.manage'))))
  with check (
    (team_id in (select private.teams_with('training.manage'))));
create policy "resources delete" on public.resources for delete to authenticated using (
    (team_id in (select private.teams_with('training.manage'))));

alter table public.dues enable row level security;
create policy "dues select" on public.dues for select to authenticated using (
    (member_id in (select private.my_members()))
    or (team_id in (select private.teams_with('finance.view'))));
create policy "dues insert" on public.dues for insert to authenticated with check (
    (team_id in (select private.teams_with('finance.manage'))));
create policy "dues update" on public.dues for update to authenticated using (
    (team_id in (select private.teams_with('finance.manage'))))
  with check (
    (team_id in (select private.teams_with('finance.manage'))));
create policy "dues delete" on public.dues for delete to authenticated using (
    (team_id in (select private.teams_with('finance.manage'))));

alter table public.transactions enable row level security;
create policy "transactions select" on public.transactions for select to authenticated using (
    (team_id in (select private.teams_with('finance.view'))));
create policy "transactions insert" on public.transactions for insert to authenticated with check (
    (team_id in (select private.teams_with('finance.manage'))));
create policy "transactions update" on public.transactions for update to authenticated using (
    (team_id in (select private.teams_with('finance.manage'))))
  with check (
    (team_id in (select private.teams_with('finance.manage'))));
create policy "transactions delete" on public.transactions for delete to authenticated using (
    (team_id in (select private.teams_with('finance.manage'))));

alter table public.budget_lines enable row level security;
create policy "budget_lines select" on public.budget_lines for select to authenticated using (
    (team_id in (select private.teams_with('finance.view')))
    or (team_id in (select private.teams_with('tournaments.manage'))));
create policy "budget_lines insert" on public.budget_lines for insert to authenticated with check (
    (team_id in (select private.teams_with('finance.manage'))));
create policy "budget_lines update" on public.budget_lines for update to authenticated using (
    (team_id in (select private.teams_with('finance.manage'))))
  with check (
    (team_id in (select private.teams_with('finance.manage'))));
create policy "budget_lines delete" on public.budget_lines for delete to authenticated using (
    (team_id in (select private.teams_with('finance.manage'))));

alter table public.reimbursements enable row level security;
create policy "reimbursements select" on public.reimbursements for select to authenticated using (
    (member_id in (select private.my_members()))
    or (team_id in (select private.teams_with('finance.view'))));
create policy "reimbursements insert" on public.reimbursements for insert to authenticated with check (
    (member_id in (select private.my_members()) and status = 'submitted'));
create policy "reimbursements update" on public.reimbursements for update to authenticated using (
    (team_id in (select private.teams_with('finance.manage'))))
  with check (
    (team_id in (select private.teams_with('finance.manage'))));
create policy "reimbursements delete" on public.reimbursements for delete to authenticated using (
    (member_id in (select private.my_members()) and status = 'submitted'));

alter table public.fundraisers enable row level security;
create policy "fundraisers select" on public.fundraisers for select to authenticated using (
    (team_id in (select private.my_teams())));
create policy "fundraisers insert" on public.fundraisers for insert to authenticated with check (
    (team_id in (select private.teams_with('fundraising.manage'))));
create policy "fundraisers update" on public.fundraisers for update to authenticated using (
    (team_id in (select private.teams_with('fundraising.manage'))))
  with check (
    (team_id in (select private.teams_with('fundraising.manage'))));
create policy "fundraisers delete" on public.fundraisers for delete to authenticated using (
    (team_id in (select private.teams_with('fundraising.manage'))));

alter table public.tasks enable row level security;
create policy "tasks select" on public.tasks for select to authenticated using (
    (team_id in (select private.teams_with('officers.view')))
    or (assignee_id in (select private.my_members())));
create policy "tasks insert" on public.tasks for insert to authenticated with check (
    (team_id in (select private.teams_with('officers.view'))));
create policy "tasks update" on public.tasks for update to authenticated using (
    (team_id in (select private.teams_with('officers.view')))
    or (assignee_id in (select private.my_members())))
  with check (
    (team_id in (select private.teams_with('officers.view')))
    or (assignee_id in (select private.my_members())));
create policy "tasks delete" on public.tasks for delete to authenticated using (
    (team_id in (select private.teams_with('officers.view'))));

alter table public.announcements enable row level security;
create policy "announcements select" on public.announcements for select to authenticated using (
    (team_id in (select private.my_teams()) and audience = 'team')
    or (team_id in (select private.teams_with('officers.view'))));
create policy "announcements insert" on public.announcements for insert to authenticated with check (
    (team_id in (select private.teams_with('announcements.manage'))));
create policy "announcements update" on public.announcements for update to authenticated using (
    (team_id in (select private.teams_with('announcements.manage'))))
  with check (
    (team_id in (select private.teams_with('announcements.manage'))));
create policy "announcements delete" on public.announcements for delete to authenticated using (
    (team_id in (select private.teams_with('announcements.manage'))));

alter table public.positions enable row level security;
create policy "positions select" on public.positions for select to authenticated using (
    (team_id in (select private.my_teams())));
create policy "positions insert" on public.positions for insert to authenticated with check (
    (team_id in (select private.teams_with('roles.assign'))));
create policy "positions update" on public.positions for update to authenticated using (
    (team_id in (select private.teams_with('roles.assign'))))
  with check (
    (team_id in (select private.teams_with('roles.assign'))));
create policy "positions delete" on public.positions for delete to authenticated using (
    (team_id in (select private.teams_with('roles.assign'))));

alter table public.succession enable row level security;
create policy "succession select" on public.succession for select to authenticated using (
    (team_id in (select private.teams_with('officers.view'))));
create policy "succession insert" on public.succession for insert to authenticated with check (
    (team_id in (select private.teams_with('roles.assign'))));
create policy "succession update" on public.succession for update to authenticated using (
    (team_id in (select private.teams_with('roles.assign'))))
  with check (
    (team_id in (select private.teams_with('roles.assign'))));
create policy "succession delete" on public.succession for delete to authenticated using (
    (team_id in (select private.teams_with('roles.assign'))));

alter table public.documents enable row level security;
create policy "documents select" on public.documents for select to authenticated using (
    (team_id in (select private.my_teams()) and audience = 'team')
    or (team_id in (select private.teams_with('officers.view'))));
create policy "documents insert" on public.documents for insert to authenticated with check (
    (team_id in (select private.teams_with('documents.manage')))
    or (team_id in (select private.teams_with('officers.view')) and kind = 'transition'));
create policy "documents update" on public.documents for update to authenticated using (
    (team_id in (select private.teams_with('documents.manage')))
    or (team_id in (select private.teams_with('officers.view')) and kind = 'transition'))
  with check (
    (team_id in (select private.teams_with('documents.manage')))
    or (team_id in (select private.teams_with('officers.view')) and kind = 'transition'));
create policy "documents delete" on public.documents for delete to authenticated using (
    (team_id in (select private.teams_with('documents.manage'))));

alter table public.achievements enable row level security;
create policy "achievements select" on public.achievements for select to authenticated using (
    (team_id in (select private.my_teams())));
create policy "achievements insert" on public.achievements for insert to authenticated with check (
    (team_id in (select private.teams_with('site.edit'))));
create policy "achievements update" on public.achievements for update to authenticated using (
    (team_id in (select private.teams_with('site.edit'))))
  with check (
    (team_id in (select private.teams_with('site.edit'))));
create policy "achievements delete" on public.achievements for delete to authenticated using (
    (team_id in (select private.teams_with('site.edit'))));

alter table public.sites enable row level security;
create policy "sites select" on public.sites for select to authenticated using (
    (team_id in (select private.my_teams())));
create policy "sites insert" on public.sites for insert to authenticated with check (
    (team_id in (select private.teams_with('site.edit'))));
create policy "sites update" on public.sites for update to authenticated using (
    (team_id in (select private.teams_with('site.edit'))))
  with check (
    (team_id in (select private.teams_with('site.edit'))));
create policy "sites delete" on public.sites for delete to authenticated using (
    (team_id in (select private.teams_with('approve'))));

alter table public.interests enable row level security;
create policy "interests select" on public.interests for select to authenticated using (
    (team_id in (select private.teams_with('members.manage'))));
create policy "interests update" on public.interests for update to authenticated using (
    (team_id in (select private.teams_with('members.manage'))))
  with check (
    (team_id in (select private.teams_with('members.manage'))));
create policy "interests delete" on public.interests for delete to authenticated using (
    (team_id in (select private.teams_with('members.manage'))));

alter table public.audit_log enable row level security;
create policy "audit_log select" on public.audit_log for select to authenticated using (
    (team_id in (select private.teams_with('audit.view'))));

-- Everything one person may see, in one request. It runs with their own permissions.
create function public.load_team(p_team uuid) returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'members', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.members t where t.team_id = p_team),
    'events', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.events t where t.team_id = p_team),
    'goals', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.goals t where t.team_id = p_team),
    'skill_ratings', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.skill_ratings t where t.team_id = p_team),
    'tournaments', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.tournaments t where t.team_id = p_team),
    'tournament_events', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.tournament_events t where t.team_id = p_team),
    'entries', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.entries t where t.team_id = p_team),
    'participants', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.participants t where t.team_id = p_team),
    'judges', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.judges t where t.team_id = p_team),
    'results', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.results t where t.team_id = p_team),
    'meetings', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.meetings t where t.team_id = p_team),
    'checkin_codes', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.checkin_codes t where t.team_id = p_team),
    'attendance', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.attendance t where t.team_id = p_team),
    'prep_items', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.prep_items t where t.team_id = p_team),
    'prep_done', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.prep_done t where t.team_id = p_team),
    'practice_pairs', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.practice_pairs t where t.team_id = p_team),
    'feedback', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.feedback t where t.team_id = p_team),
    'mocks', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.mocks t where t.team_id = p_team),
    'mock_rounds', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.mock_rounds t where t.team_id = p_team),
    'resources', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.resources t where t.team_id = p_team),
    'dues', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.dues t where t.team_id = p_team),
    'transactions', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.transactions t where t.team_id = p_team),
    'budget_lines', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.budget_lines t where t.team_id = p_team),
    'reimbursements', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.reimbursements t where t.team_id = p_team),
    'fundraisers', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.fundraisers t where t.team_id = p_team),
    'tasks', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.tasks t where t.team_id = p_team),
    'announcements', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.announcements t where t.team_id = p_team),
    'positions', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.positions t where t.team_id = p_team),
    'succession', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.succession t where t.team_id = p_team),
    'documents', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.documents t where t.team_id = p_team),
    'achievements', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.achievements t where t.team_id = p_team),
    'sites', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.sites t where t.team_id = p_team),
    'interests', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.interests t where t.team_id = p_team),
    'audit_log', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.audit_log t where t.team_id = p_team)
  )
$$;
revoke all on function public.load_team(uuid) from public, anon;
grant execute on function public.load_team(uuid) to authenticated;

-- Events copied into every new team.
create table private.default_events (sort int primary key, spec jsonb not null);
insert into private.default_events values
  (1, '{"name":"Public Forum Debate","abbr":"PF","category":"debate","entry_size":2,"prep_seconds":180,"grace_seconds":0,"description":"Two against two on a current issue, argued so anyone could follow it. A coin flip decides sides and speaking order.","segments":[{"label":"First speaker, Team A","seconds":240,"side":"A"},{"label":"First speaker, Team B","seconds":240,"side":"B"},{"label":"Crossfire","seconds":180},{"label":"Second speaker, Team A","seconds":240,"side":"A"},{"label":"Second speaker, Team B","seconds":240,"side":"B"},{"label":"Crossfire","seconds":180},{"label":"Summary, Team A","seconds":180,"side":"A"},{"label":"Summary, Team B","seconds":180,"side":"B"},{"label":"Grand crossfire","seconds":180},{"label":"Final focus, Team A","seconds":120,"side":"A"},{"label":"Final focus, Team B","seconds":120,"side":"B"}]}'),
  (2, '{"name":"Lincoln-Douglas Debate","abbr":"LD","category":"debate","entry_size":1,"prep_seconds":240,"grace_seconds":0,"description":"One against one on a question of values: what we ought to do, and why.","segments":[{"label":"Affirmative constructive","seconds":360,"side":"A"},{"label":"Cross-examination by negative","seconds":180},{"label":"Negative constructive","seconds":420,"side":"B"},{"label":"Cross-examination by affirmative","seconds":180},{"label":"Affirmative rebuttal","seconds":240,"side":"A"},{"label":"Negative rebuttal","seconds":360,"side":"B"},{"label":"Affirmative rebuttal","seconds":180,"side":"A"}]}'),
  (3, '{"name":"Congressional Debate","abbr":"CON","category":"debate","entry_size":1,"prep_seconds":0,"grace_seconds":0,"description":"A mock legislature. Students write bills, speak for or against them and question each other.","segments":[{"label":"Speech","seconds":180},{"label":"Questioning","seconds":120}]}'),
  (4, '{"name":"Original Oratory","abbr":"OO","category":"platform","entry_size":1,"segments":[{"label":"Speech","seconds":600}],"prep_seconds":0,"grace_seconds":30,"description":"A memorized persuasive speech the student wrote about something they care about."}'),
  (5, '{"name":"Informative Speaking","abbr":"INF","category":"platform","entry_size":1,"segments":[{"label":"Speech","seconds":600}],"prep_seconds":0,"grace_seconds":30,"description":"A memorized speech that teaches the audience something new, often with visual aids."}'),
  (6, '{"name":"Extemporaneous Speaking","abbr":"EXT","category":"limited","entry_size":1,"segments":[{"label":"Speech","seconds":420}],"prep_seconds":1800,"grace_seconds":30,"description":"Draw a current-events question, prepare for 30 minutes, then give a 7-minute answer."}'),
  (7, '{"name":"Impromptu Speaking","abbr":"IMP","category":"limited","entry_size":1,"segments":[{"label":"Prepare and speak","seconds":420}],"prep_seconds":0,"grace_seconds":30,"description":"Draw a topic, then split 7 minutes between preparing and speaking however you like."}'),
  (8, '{"name":"Poetry","abbr":"POE","category":"interp","entry_size":1,"segments":[{"label":"Speech","seconds":300}],"prep_seconds":0,"grace_seconds":30,"description":"Perform one poem or a set of poems from a manuscript."}'),
  (9, '{"name":"Prose","abbr":"PRO","category":"interp","entry_size":1,"segments":[{"label":"Speech","seconds":300}],"prep_seconds":0,"grace_seconds":30,"description":"Perform a cutting from a story, novel or essay from a manuscript."}'),
  (10, '{"name":"Duo Interpretation","abbr":"DUO","category":"interp","entry_size":2,"segments":[{"label":"Speech","seconds":600}],"prep_seconds":0,"grace_seconds":30,"description":"Two performers share one scene without touching or looking at each other."}'),
  (11, '{"name":"Dramatic Interpretation","abbr":"DI","category":"interp","entry_size":1,"segments":[{"label":"Speech","seconds":600}],"prep_seconds":0,"grace_seconds":30,"description":"A memorized performance of a serious cutting from published literature."}'),
  (12, '{"name":"Humorous Interpretation","abbr":"HI","category":"interp","entry_size":1,"segments":[{"label":"Speech","seconds":600}],"prep_seconds":0,"grace_seconds":30,"description":"A memorized comic performance, often playing many characters."}'),
  (13, '{"name":"Storytelling","abbr":"STO","category":"interp","entry_size":1,"segments":[{"label":"Speech","seconds":300}],"prep_seconds":0,"grace_seconds":30,"description":"Retell a story in your own words, as if to a live audience of listeners."}'),
  (14, '{"name":"Broadcasting","abbr":"BRO","category":"other","entry_size":1,"segments":[{"label":"Speech","seconds":300}],"prep_seconds":0,"grace_seconds":30,"description":"Write and deliver a news broadcast. Rules and time vary, so check the tournament invitation."}');
