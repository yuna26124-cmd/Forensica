import { roleCan, type Capability } from './access';
import { isLive } from './tournament';
import type { Data, Entry, Member, TableName, Tables, Team } from './types';
import { ymd } from './util';

/*
  Checks that go beyond "may this role edit this table". The demo runs them here; the real database
  runs the same checks as triggers in supabase/migrations/0003_triggers.sql. Change both together.
*/

type Row = Record<string, unknown>;
const changed = (a: Row | null, b: Row, key: string) => JSON.stringify(a?.[key] ?? null) !== JSON.stringify(b[key] ?? null);

export class RuleError extends Error {}
const stop = (message: string): never => { throw new RuleError(message); };

export function checkTeam(old: Team, next: Team, me: Member) {
  if (!roleCan(me.role, 'team.manage')) stop('Only the advisor or president can change team settings.');
  if (old.school_approval_on !== next.school_approval_on && !roleCan(me.role, 'approve')) stop('Only the faculty advisor can record school approval.');
}

export function checkRow<T extends TableName>(table: T, action: 'insert' | 'update' | 'delete', old: Tables[T] | null, next: Tables[T], me: Member, data: Data): Tables[T] {
  const o = old as unknown as Row | null, n = { ...next } as unknown as Row;
  const can = (c: Capability) => roleCan(me.role, c);
  const approver = can('approve');
  const only = (...keys: string[]) => Object.keys(n).filter(k => changed(o, n, k) && !keys.includes(k)).length === 0;

  switch (table) {
    case 'members': {
      if (action === 'delete') { if (n.id === me.id) stop('You can’t remove your own record.'); break; }
      const roleChange = action === 'insert' ? n.role !== 'member' : changed(o, n, 'role');
      if (roleChange) {
        if (!can('roles.assign')) stop('Only the advisor or president can assign roles.');
        if ((n.role === 'advisor' || o?.role === 'advisor') && !approver) stop('Only a faculty advisor can add or change an advisor.');
        if (action === 'update' && n.id === me.id) stop('You can’t change your own role. Ask another advisor or the president.');
      }
      if (action === 'update' && o?.role === 'advisor' && !approver) stop('Only a faculty advisor can change an advisor’s record.');
      if (action === 'insert' ? n.user_id : changed(o, n, 'user_id')) stop('Sign-in links are set by invite codes only.');
      if (action === 'update' && !can('members.manage') && !only('event_ids', 'experience')) stop('You can change your own events and experience. Ask the secretary for anything else.');
      break;
    }
    case 'tournaments':
      if (action === 'delete') break;
      if (changed(o, { approved: false, ...n }, 'approved') && (o?.approved || n.approved) && !approver) stop('Only the faculty advisor can approve a tournament.');
      if (n.status !== 'planning' && !n.approved) stop('The faculty advisor has to approve this tournament before sign-ups open.');
      break;
    case 'entries': {
      if (action === 'delete') break;
      const e = n as unknown as Entry;
      const t = data.tournaments.find(x => x.id === e.tournament_id);
      const offered = data.tournament_events.find(x => x.tournament_id === e.tournament_id && x.event_id === e.event_id);
      if (!t || !offered) return stop('That event isn’t offered at this tournament.');
      if (e.partner_id === e.member_id) stop('A student can’t be their own partner.');
      if (data.entries.some(x => x.id !== e.id && x.tournament_id === e.tournament_id && x.event_id === e.event_id && x.member_id === e.member_id)) stop('This student already has an entry in that event.');
      if (!can('tournaments.manage')) {
        if (t.status !== 'open') stop('Sign-ups aren’t open for this tournament.');
        if (t.registration_deadline < ymd()) stop('The sign-up deadline has passed. Talk to the tournament coordinator.');
      }
      if (e.status === 'confirmed' && (!o || ['status', 'event_id', 'member_id', 'partner_id'].some(k => changed(o, n, k)))) {
        const others = data.entries.filter(x => x.id !== e.id && x.tournament_id === t.id && x.status === 'confirmed');
        if (others.length >= t.max_entries) stop(`All ${t.max_entries} entries are taken. Put this one on the waitlist.`);
        for (const who of [e.member_id, e.partner_id]) {
          if (!who) continue;
          const mine = others.filter(x => x.member_id === who || x.partner_id === who);
          const name = data.members.find(m => m.id === who)?.name ?? 'This student';
          if (mine.length >= t.max_events) stop(`${name} already has ${mine.length} confirmed events, the limit here.`);
          if (offered.pattern && mine.some(x => data.tournament_events.find(y => y.tournament_id === t.id && y.event_id === x.event_id)?.pattern === offered.pattern)) stop(`${name} is already confirmed for another event in Pattern ${offered.pattern}, which runs at the same time.`);
        }
      }
      break;
    }
    case 'participants':
      if (action === 'update' && !can('tournaments.manage') && !only('transport')) stop('You can only change how you’re getting there.');
      break;
    case 'dues':
      if (action !== 'delete' && n.status !== 'waived') n.status = (n.paid as number) >= (n.amount as number) ? 'paid' : (n.paid as number) > 0 ? 'partial' : 'unpaid';
      break;
    case 'reimbursements':
      if (action !== 'update') break;
      if (!only('status')) stop('A submitted request can’t be edited. Ask for a new one.');
      if (n.status === 'approved' || n.status === 'denied') {
        if (!approver) stop('Only the faculty advisor can approve or deny a reimbursement.');
        if (n.member_id === me.id) stop('You can’t approve your own reimbursement.');
      }
      if (n.status === 'paid' && o?.status !== 'approved') stop('It has to be approved before it can be marked paid.');
      break;
    case 'fundraisers':
      if (action === 'delete') break;
      if (action === 'insert') n.raised = 0;
      if (action === 'update' && changed(o, n, 'raised')) stop('The total raised comes from recorded income.');
      if ((o?.approved ?? false) !== n.approved && !approver) stop('Only the faculty advisor can approve a fundraiser.');
      if (n.status !== 'idea' && !n.approved) stop('The faculty advisor has to approve this fundraiser before it starts.');
      break;
    case 'tasks':
      if (action === 'update' && !can('officers.view') && !only('status')) stop('You can only update the status of your own tasks.');
      break;
    case 'announcements':
      if (action === 'insert') n.author_id = me.id;
      break;
    case 'achievements':
      if (action === 'delete') break;
      if (!approver) { if (action === 'insert' || changed(o, n, 'title') || changed(o, n, 'detail')) n.approved = false; else if (changed(o, n, 'approved') && n.approved) stop('Only the faculty advisor can approve public content.'); }
      break;
    case 'sites':
      if (action === 'delete') break;
      if (!approver) {
        if (changed(o, n, 'contact')) n.contact_approved = false;
        for (const key of ['published', 'contact_approved', 'form_open']) if (n[key] && !o?.[key]) stop('Only the faculty advisor can publish the site, its contact details or its form.');
      }
      break;
  }
  return n as unknown as Tables[T];
}

/** Knock-on updates: a new entry adds the student to the travel list, and recorded income moves the fundraiser total. */
export function settle(data: Data, makeId: () => string): Data {
  const participants = [...data.participants];
  for (const e of data.entries.filter(isLive)) for (const who of [e.member_id, e.partner_id]) {
    if (who && !participants.some(p => p.tournament_id === e.tournament_id && p.member_id === who)) {
      participants.push({ id: makeId(), team_id: e.team_id, tournament_id: e.tournament_id, member_id: who, permission: 'needed', transport: 'undecided', attended: null });
    }
  }
  const fundraisers = data.fundraisers.map(f => {
    const raised = data.transactions.filter(t => t.fundraiser_id === f.id).reduce((a, t) => a + (t.kind === 'income' ? t.amount : 0), 0);
    return raised === f.raised ? f : { ...f, raised };
  });
  return { ...data, participants, fundraisers };
}
