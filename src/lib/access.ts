import type { Data, Member, Role, TableName } from './types';

/*
  THE RULE BOOK
  This one file decides who may see and change what.
  - The app reads it to hide pages and buttons, and the demo enforces it on every read and write.
  - `npm run generate` turns it into PostgreSQL row-level security policies, so the database
    enforces exactly the same rules even if someone bypasses the website.
*/

export const ROLES: Record<Role, string> = {
  advisor: 'Faculty advisor', president: 'President', vice_president: 'Vice President', secretary: 'Secretary',
  treasurer: 'Treasurer', tournament_coordinator: 'Tournament Coordinator', fundraising_officer: 'Fundraising Officer',
  communications_officer: 'Communications Officer', member: 'General Member',
};

const everyOfficer: Role[] = ['advisor', 'president', 'vice_president', 'secretary', 'treasurer', 'tournament_coordinator', 'fundraising_officer', 'communications_officer'];

export const CAPABILITIES = {
  'team.manage': { label: 'Change team settings', roles: ['advisor', 'president'] },
  'roles.assign': { label: 'Assign roles, positions and successors', roles: ['advisor', 'president'] },
  'members.manage': { label: 'Add, edit and import members', roles: ['advisor', 'president', 'vice_president', 'secretary'] },
  'development.view': { label: 'See and write everyone’s goals and feedback', roles: ['advisor', 'president', 'vice_president'] },
  'tournaments.manage': { label: 'Run tournaments, entries and forms', roles: ['advisor', 'president', 'vice_president', 'tournament_coordinator'] },
  'attendance.manage': { label: 'Take attendance and see everyone’s', roles: ['advisor', 'president', 'vice_president', 'secretary', 'tournament_coordinator'] },
  'meetings.manage': { label: 'Schedule meetings, write minutes', roles: ['advisor', 'president', 'vice_president', 'secretary'] },
  'announcements.manage': { label: 'Post announcements', roles: ['advisor', 'president', 'vice_president', 'secretary', 'communications_officer'] },
  'training.manage': { label: 'Run practice plans and mock tournaments', roles: ['advisor', 'president', 'vice_president', 'tournament_coordinator'] },
  'officers.view': { label: 'Use the officer desk', roles: everyOfficer },
  'documents.manage': { label: 'Edit the constitution and policies', roles: ['advisor', 'president', 'vice_president', 'secretary'] },
  'finance.view': { label: 'See all dues and money records', roles: ['advisor', 'president', 'treasurer'] },
  'finance.manage': { label: 'Record dues, income and expenses', roles: ['advisor', 'treasurer'] },
  'fundraising.manage': { label: 'Plan fundraisers', roles: ['advisor', 'president', 'treasurer', 'fundraising_officer'] },
  'site.edit': { label: 'Edit the public website', roles: ['advisor', 'president', 'communications_officer'] },
  'approve': { label: 'Give faculty approval (trips, fundraisers, reimbursements, public content)', roles: ['advisor'] },
  'audit.view': { label: 'See the audit log', roles: ['advisor'] },
} satisfies Record<string, { label: string; roles: Role[] }>;

export type Capability = keyof typeof CAPABILITIES;

export const roleCan = (role: Role, cap: Capability) => (CAPABILITIES[cap].roles as Role[]).includes(role);

/*
  Each rule is a list of alternatives; any one is enough. Inside one alternative, "&" means "and".
    team            anyone on this team
    cap:x           anyone whose role has capability x
    own:column      the row belongs to the signed-in person
    column=value    the row has this value
*/
interface TableRules { select: string[]; insert: string[]; update: string[]; delete: string[] }
const run = (cap: Capability) => ({ insert: [`cap:${cap}`], update: [`cap:${cap}`], delete: [`cap:${cap}`] });

export const RULES: Record<TableName, TableRules> = {
  members: { select: ['team'], insert: ['cap:members.manage'], update: ['cap:members.manage', 'own:id'], delete: ['cap:approve'] },
  events: { select: ['team'], ...run('tournaments.manage') },
  goals: { select: ['own:member_id', 'cap:development.view'], insert: ['own:member_id', 'cap:development.view'], update: ['own:member_id', 'cap:development.view'], delete: ['own:member_id', 'cap:development.view'] },
  skill_ratings: { select: ['own:member_id', 'cap:development.view'], insert: ['own:member_id', 'cap:development.view'], update: ['cap:development.view'], delete: ['cap:development.view'] },
  tournaments: { select: ['team'], ...run('tournaments.manage') },
  tournament_events: { select: ['team'], ...run('tournaments.manage') },
  entries: { select: ['team'], insert: ['cap:tournaments.manage', 'own:member_id&status=requested'], update: ['cap:tournaments.manage'], delete: ['cap:tournaments.manage', 'own:member_id&status=requested', 'own:member_id&status=waitlisted'] },
  participants: { select: ['own:member_id', 'cap:tournaments.manage'], insert: ['cap:tournaments.manage'], update: ['cap:tournaments.manage', 'own:member_id'], delete: ['cap:tournaments.manage'] },
  judges: { select: ['cap:tournaments.manage'], ...run('tournaments.manage') },
  results: { select: ['team'], ...run('tournaments.manage') },
  meetings: { select: ['team&audience=team', 'cap:officers.view'], ...run('meetings.manage') },
  checkin_codes: { select: ['cap:attendance.manage'], ...run('attendance.manage') },
  attendance: { select: ['own:member_id', 'cap:attendance.manage'], insert: ['cap:attendance.manage', 'own:member_id&status=excuse_requested'], update: ['cap:attendance.manage'], delete: ['cap:attendance.manage'] },
  prep_items: { select: ['team'], ...run('training.manage') },
  prep_done: { select: ['own:member_id', 'cap:training.manage'], insert: ['own:member_id'], update: ['own:member_id'], delete: ['own:member_id'] },
  practice_pairs: { select: ['team'], ...run('training.manage') },
  feedback: { select: ['own:member_id', 'cap:development.view'], insert: ['own:member_id', 'cap:development.view'], update: ['cap:development.view'], delete: ['cap:development.view'] },
  mocks: { select: ['team'], ...run('training.manage') },
  mock_rounds: { select: ['team'], ...run('training.manage') },
  resources: { select: ['team'], ...run('training.manage') },
  dues: { select: ['own:member_id', 'cap:finance.view'], ...run('finance.manage') },
  transactions: { select: ['cap:finance.view'], ...run('finance.manage') },
  budget_lines: { select: ['cap:finance.view', 'cap:tournaments.manage'], ...run('finance.manage') },
  reimbursements: { select: ['own:member_id', 'cap:finance.view'], insert: ['own:member_id&status=submitted'], update: ['cap:finance.manage'], delete: ['own:member_id&status=submitted'] },
  fundraisers: { select: ['team'], ...run('fundraising.manage') },
  tasks: { select: ['cap:officers.view', 'own:assignee_id'], insert: ['cap:officers.view'], update: ['cap:officers.view', 'own:assignee_id'], delete: ['cap:officers.view'] },
  announcements: { select: ['team&audience=team', 'cap:officers.view'], ...run('announcements.manage') },
  positions: { select: ['team'], ...run('roles.assign') },
  succession: { select: ['cap:officers.view'], ...run('roles.assign') },
  documents: { select: ['team&audience=team', 'cap:officers.view'], insert: ['cap:documents.manage', 'cap:officers.view&kind=transition'], update: ['cap:documents.manage', 'cap:officers.view&kind=transition'], delete: ['cap:documents.manage'] },
  achievements: { select: ['team'], ...run('site.edit') },
  sites: { select: ['team'], insert: ['cap:site.edit'], update: ['cap:site.edit'], delete: ['cap:approve'] },
  interests: { select: ['cap:members.manage'], insert: [], update: ['cap:members.manage'], delete: ['cap:members.manage'] },
  audit_log: { select: ['cap:audit.view'], insert: [], update: [], delete: [] },
};

export type Action = keyof TableRules;

export function allowed(table: TableName, action: Action, row: object, me: Member): boolean {
  const r = row as Record<string, unknown>;
  if (r.team_id !== me.team_id || me.status === 'alumni') return false;
  return RULES[table][action].some(alternative =>
    alternative.split('&').every(part => {
      if (part === 'team') return true;
      if (part.startsWith('cap:')) return roleCan(me.role, part.slice(4) as Capability);
      if (part.startsWith('own:')) return r[part.slice(4)] === me.id;
      const [column, value] = part.split('=');
      return String(r[column]) === value;
    }));
}

/** Everything this person may see, and nothing else. */
export function visibleTo(me: Member, data: Data): Data {
  const out = {} as Record<TableName, unknown[]>;
  for (const table of Object.keys(RULES) as TableName[]) {
    out[table] = (data[table] as object[]).filter(row => allowed(table, 'select', row, me));
  }
  return out as unknown as Data;
}
