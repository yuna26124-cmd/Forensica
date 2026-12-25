import type { Data, Entry, Member, Result, Role, Snapshot, TableName, Tables } from '../lib/types';
import { addDays, parseDay, ymd } from '../lib/util';
import { DEFAULT_EVENTS } from './default-events';

/*
  FICTIONAL DEMONSTRATION DATA. The school, people, tournaments and results are all made up.
  Dates are worked out from "today", so the demo always has a tournament coming up.
*/

const TABLE_ORDER: TableName[] = ['members', 'events', 'goals', 'skill_ratings', 'tournaments', 'tournament_events', 'entries', 'participants', 'judges', 'results', 'meetings', 'checkin_codes', 'attendance', 'prep_items', 'prep_done', 'practice_pairs', 'feedback', 'mocks', 'mock_rounds', 'resources', 'dues', 'transactions', 'budget_lines', 'reimbursements', 'fundraisers', 'tasks', 'announcements', 'positions', 'succession', 'documents', 'achievements', 'sites', 'interests', 'audit_log'];

export function emptyData(): Data {
  return Object.fromEntries(TABLE_ORDER.map(t => [t, []])) as unknown as Data;
}

/** The same row always gets the same id, which keeps links and tests stable. */
const makeId = (team: number, table: number, n: number) =>
  `${String(team).padStart(8, '0')}-${String(table).padStart(4, '0')}-4000-8000-${String(n).padStart(12, '0')}`;
export const DEMO_TEAM_ID = makeId(1, 0, 0);

export function buildDemo(now = new Date()): Snapshot {
  const data = emptyData();
  const team_id = DEMO_TEAM_ID;
  const add = <T extends TableName>(table: T, row: Omit<Tables[T], 'id' | 'team_id'>): string => {
    const rows = data[table] as Tables[T][];
    const id = makeId(1, TABLE_ORDER.indexOf(table) + 1, rows.length + 1);
    rows.push({ id, team_id, ...row } as unknown as Tables[T]);
    return id;
  };
  // A small repeatable random generator, so everyone sees the same demo.
  let state = 20261;
  const random = () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = (n: number) => ymd(addDays(today, n));
  const saturday = (n: number) => { const d = addDays(today, n); return ymd(addDays(d, (6 - d.getDay() + 7) % 7)); };
  const at = (dayText: string, hour: number, minute: number) => { const d = parseDay(dayText); d.setHours(hour, minute); return d.toISOString(); };
  const seniorYear = now.getFullYear() + (now.getMonth() >= 6 ? 1 : 0);
  const season = `${seniorYear - 1}-${String(seniorYear).slice(2)}`;

  const ev: Record<string, string> = {};
  DEFAULT_EVENTS.forEach((e, i) => { ev[e.abbr] = add('events', { ...e, active: true, sort: i + 1 }); });

  /* People: name, years until graduation (null = staff), role, status, experience, events */
  const people: [string, number | null, Role, Member['status'], Member['experience'], string][] = [
    ['Renata Okafor', null, 'advisor', 'active', 'varsity', ''],
    ['Julian Voss', 1, 'president', 'active', 'varsity', 'EXT IMP CON'],
    ['Amara Lindqvist', 1, 'vice_president', 'active', 'varsity', 'PF OO'],
    ['Theo Castellan', 0, 'secretary', 'active', 'varsity', 'OO INF'],
    ['Priya Raman', 2, 'treasurer', 'active', 'novice', 'LD EXT'],
    ['Marcus Ellery', 1, 'tournament_coordinator', 'active', 'novice', 'PF CON'],
    ['Sofia Benedetto', 2, 'fundraising_officer', 'active', 'novice', 'DUO POE'],
    ['Wesley Tran', 1, 'communications_officer', 'active', 'novice', 'BRO INF'],
    ['Ingrid Halloran', 2, 'member', 'active', 'novice', 'DUO DI'],
    ['Caleb Oyelaran', 3, 'member', 'active', 'new', 'IMP CON'],
    ['Naomi Fairweather', 2, 'member', 'active', 'novice', 'PF LD'],
    ['Dmitri Kessler', 1, 'member', 'active', 'varsity', 'HI IMP'],
    ['Leila Moradi', 3, 'member', 'active', 'new', 'POE PRO'],
    ['Owen Thackeray', 2, 'member', 'active', 'novice', 'CON EXT'],
    ['Jada Whitlock', 0, 'member', 'active', 'varsity', 'DI OO'],
    ['Rafael Quintero', 3, 'member', 'active', 'new', 'STO IMP'],
    ['Hana Mizuki', 2, 'member', 'active', 'novice', 'INF PRO'],
    ['Silas Drummond', 3, 'member', 'active', 'new', 'PF IMP'],
    ['Esme Calloway', 3, 'member', 'occasional', 'new', 'STO POE'],
    ['Anders Pell', 2, 'member', 'occasional', 'new', 'LD'],
    ['Tessa Vantongeren', 1, 'member', 'occasional', 'novice', 'BRO'],
    ['Kofi Asante', 3, 'member', 'occasional', 'new', 'IMP'],
    ['Lucia Farnsworth', 2, 'member', 'occasional', 'new', 'PRO DUO'],
    ['Beckett Nash', 0, 'member', 'inactive', 'novice', 'EXT'],
    ['Yara Solberg', 3, 'member', 'inactive', 'new', 'OO'],
  ];
  const m = people.map(([name, years, role, status, experience, events], i) => add('members', {
    user_id: null, name, role, status, experience, grad_year: years === null ? null : seniorYear + years,
    event_ids: events.split(' ').filter(Boolean).map(a => ev[a]), joined_on: day(i < 14 ? -112 : i < 21 ? -98 : -70),
  }));
  const [advisor, julian, amara, theo, priya, marcus, sofia, wesley, ingrid, caleb, naomi, dmitri, leila, owen, jada, rafael, hana, silas] = m;
  const students = m.slice(1);

  /* Tournaments */
  const tourney = (name: string, location: string, start: string, status: 'planning' | 'open' | 'closed' | 'completed', events: [string, string][], extra: Partial<Tables['tournaments']> = {}) => {
    const id = add('tournaments', {
      name, location, start_date: start, end_date: start, registration_deadline: ymd(addDays(parseDay(start), -8)), fee: 15,
      max_entries: 12, max_events: 2, seats: 7, entries_per_judge: 5, status, approved: status !== 'planning', permission_required: true, confirmation: '', notes: '', ...extra,
    });
    events.forEach(([abbr, pattern]) => add('tournament_events', { tournament_id: id, event_id: ev[abbr], pattern }));
    return id;
  };
  const patterns: [string, string][] = [['PF', 'A'], ['LD', 'A'], ['OO', 'A'], ['DI', 'A'], ['IMP', 'A'], ['CON', 'B'], ['INF', 'B'], ['EXT', 'B'], ['DUO', 'B'], ['HI', 'B'], ['POE', 'B'], ['PRO', 'A'], ['STO', 'B']];
  const t1 = tourney('Fallen Oak Novice Open', 'Fallen Oak High School', saturday(-82), 'completed', patterns, { confirmation: 'FO-1182' });
  const t2 = tourney('Stones Ferry Invitational', 'Stones Ferry High School', saturday(-54), 'completed', patterns, { confirmation: 'SF-2207' });
  const t3 = tourney('Copper Ridge Classic', 'Copper Ridge High School', saturday(-26), 'completed', patterns, { confirmation: 'CR-0349' });
  const t4 = tourney('Larkspur Valley Invitational', 'Larkspur Valley High School', saturday(18), 'open', patterns, {
    max_entries: 10, seats: 7, notes: 'Bus lane drop-off opens at 7:15 AM. Bring lunch money, and pack printed copies of every manuscript.' });
  const t5 = tourney('Tall Pines Speech Showdown', 'Online (recorded rounds)', saturday(39), 'open', [['OO', ''], ['INF', ''], ['DI', ''], ['HI', ''], ['POE', ''], ['PRO', '']], {
    end_date: ymd(addDays(parseDay(saturday(39)), 1)), fee: 12, seats: 0, permission_required: false, max_entries: 16, notes: 'Recorded event. Videos are filmed at Thursday practice and uploaded by the coordinator.' });
  const t6 = tourney('Middle Valley District Qualifier', 'Granger Hall High School', saturday(74), 'planning', patterns.filter(([a]) => !['IMP', 'POE', 'PRO', 'STO'].includes(a)), { fee: 20, max_entries: 14, entries_per_judge: 4, notes: 'Waiting for faculty approval before sign-ups open.' });

  /* Results from past tournaments: event, student, partner, place, field, wins, losses, rank average, elimination round, award */
  type R = [string, string, string | null, number, number, number | null, number | null, number | null, Result['elim_round'], string];
  const past: [string, R[]][] = [
    [t1, [
      ['EXT', julian, null, 6, 14, null, null, 3.0, 'none', ''], ['OO', amara, null, 9, 18, null, null, 3.7, 'none', ''],
      ['PF', naomi, silas, 14, 20, 1, 3, null, 'none', ''], ['HI', dmitri, null, 4, 11, null, null, 2.3, 'finals', '4th place'],
      ['DI', jada, null, 5, 12, null, null, 2.7, 'finals', ''], ['CON', owen, null, 12, 17, null, null, 4.5, 'none', ''],
      ['INF', hana, null, 10, 13, null, null, 4.0, 'none', '']]],
    [t2, [
      ['EXT', julian, null, 4, 16, null, null, 2.3, 'finals', '4th place'], ['PF', amara, marcus, 7, 22, 3, 1, null, 'quarterfinals', ''],
      ['OO', theo, null, 5, 19, null, null, 2.7, 'semifinals', ''], ['HI', dmitri, null, 3, 12, null, null, 2.0, 'finals', '3rd place'],
      ['DI', jada, null, 3, 15, null, null, 1.7, 'finals', '3rd place'], ['LD', priya, null, 11, 18, 2, 2, null, 'none', ''],
      ['PF', naomi, silas, 12, 22, 2, 2, null, 'none', ''], ['CON', owen, null, 8, 18, null, null, 3.5, 'none', ''],
      ['INF', hana, null, 7, 14, null, null, 3.0, 'none', ''], ['IMP', caleb, null, 15, 20, null, null, 4.3, 'none', '']]],
    [t3, [
      ['EXT', julian, null, 2, 18, null, null, 1.7, 'finals', '2nd place'], ['CON', julian, null, 5, 20, null, null, 2.5, 'semifinals', ''],
      ['PF', amara, marcus, 3, 24, 4, 0, null, 'semifinals', 'Semifinalist'], ['OO', theo, null, 4, 20, null, null, 2.0, 'finals', '4th place'],
      ['HI', dmitri, null, 1, 13, null, null, 1.3, 'finals', 'Champion'], ['DI', jada, null, 2, 14, null, null, 1.3, 'finals', '2nd place'],
      ['LD', priya, null, 8, 20, 3, 1, null, 'octafinals', ''], ['PF', naomi, silas, 9, 24, 2, 2, null, 'none', ''],
      ['CON', owen, null, 6, 20, null, null, 2.8, 'semifinals', ''], ['INF', hana, null, 4, 15, null, null, 2.3, 'finals', '4th place'],
      ['IMP', caleb, null, 9, 21, null, null, 3.3, 'none', ''], ['DUO', sofia, ingrid, 5, 9, null, null, 2.7, 'finals', '']]],
  ];
  for (const [tournament_id, rows] of past) {
    const day0 = data.tournaments.find(t => t.id === tournament_id)!.start_date;
    const went = new Set<string>();
    for (const [abbr, member_id, partner_id, place, field_size, prelim_wins, prelim_losses, prelim_rank_avg, elim_round, award] of rows) {
      add('results', { tournament_id, event_id: ev[abbr], member_id, partner_id, place, field_size, prelim_wins, prelim_losses, prelim_rank_avg, elim_round, award, qualified_for: abbr === 'HI' && place === 1 ? 'State championship' : '' });
      add('entries', { tournament_id, event_id: ev[abbr], member_id, partner_id, status: 'confirmed', created_at: at(ymd(addDays(parseDay(day0), -14)), 16, 0) });
      went.add(member_id); if (partner_id) went.add(partner_id);
    }
    [...went].forEach((member_id, i) => add('participants', { tournament_id, member_id, permission: 'signed', transport: i < 7 ? 'team' : 'own', attended: true }));
    add('judges', { tournament_id, name: 'Dana Voss', kind: 'parent', confirmed: true });
    add('judges', { tournament_id, name: 'Luis Quintero', kind: 'parent', confirmed: true });
  }

  /* Sign-ups for the next tournament, including one Pattern clash for the coordinator to fix */
  const signups: [string, string, string, string | null, Entry['status']][] = [
    [t4, 'PF', amara, marcus, 'confirmed'], [t4, 'EXT', julian, null, 'confirmed'], [t4, 'DI', jada, null, 'confirmed'], [t4, 'HI', dmitri, null, 'confirmed'],
    [t4, 'INF', hana, null, 'confirmed'], [t4, 'CON', owen, null, 'confirmed'], [t4, 'LD', priya, null, 'confirmed'],
    [t4, 'IMP', caleb, null, 'requested'], [t4, 'PF', naomi, null, 'requested'], [t4, 'IMP', dmitri, null, 'requested'],
    [t4, 'POE', leila, null, 'requested'], [t4, 'CON', caleb, null, 'requested'], [t4, 'OO', jada, null, 'requested'], [t4, 'STO', rafael, null, 'waitlisted'],
    [t5, 'OO', theo, null, 'confirmed'], [t5, 'DI', jada, null, 'confirmed'], [t5, 'POE', leila, null, 'requested'], [t5, 'INF', hana, null, 'requested'],
  ];
  signups.forEach(([tournament_id, abbr, member_id, partner_id, status], i) => add('entries', { tournament_id, event_id: ev[abbr], member_id, partner_id, status, created_at: at(day(-9 + Math.floor(i / 3)), 16, i) }));
  const travel: [string, 'needed' | 'sent' | 'signed', 'team' | 'own' | 'undecided'][] = [[amara, 'signed', 'team'], [marcus, 'signed', 'team'], [julian, 'signed', 'team'], [jada, 'signed', 'team'], [dmitri, 'sent', 'team'], [hana, 'signed', 'own'], [owen, 'sent', 'team'], [priya, 'signed', 'team'], [caleb, 'needed', 'undecided'], [naomi, 'needed', 'team'], [leila, 'needed', 'undecided']];
  travel.forEach(([member_id, permission, transport]) => add('participants', { tournament_id: t4, member_id, permission, transport, attended: null }));
  [theo, jada, leila, hana].forEach(member_id => add('participants', { tournament_id: t5, member_id, permission: 'needed', transport: 'own', attended: null }));
  add('judges', { tournament_id: t4, name: 'Dana Voss', kind: 'parent', confirmed: true });
  add('judges', { tournament_id: t4, name: 'Aisha Oyelaran', kind: 'parent', confirmed: true });
  add('judges', { tournament_id: t4, name: 'Greg Thackeray', kind: 'parent', confirmed: false });
  add('judges', { tournament_id: t5, name: 'Renata Okafor', kind: 'teacher', confirmed: true });

  /* Weekly Thursday meetings and practices */
  const thisThursday = (4 - today.getDay() + 7) % 7;
  const reliability = [1, .97, .95, .93, .9, .92, .88, .9, .86, .8, .84, .93, .82, .87, .9, .76, .89, .81, .45, .4, .5, .38, .42, .12, .05];
  const topics = ['Reading a ballot', 'Hooks and first lines', 'Signposting', 'Evidence that holds up', 'Gestures with a purpose', 'Crossfire questions', 'Cutting a script', 'Planning the next tournament'];
  for (let w = -11; w <= 9; w++) {
    const date = day(thisThursday + w * 7), topic = topics[(w + 16) % topics.length];
    const over = w < 0;
    const morning = add('meetings', { title: 'Team meeting', kind: 'meeting', audience: 'team', starts_at: at(date, 7, 40), ends_at: at(date, 8, 10), location: 'Room 214', agenda: `Announcements\n${topic}\nSign-up reminders`, minutes: over ? `Covered ${topic.toLowerCase()}. Officers gave updates on sign-ups and dues.` : '', minutes_approved: w < -1 });
    const practice = add('meetings', { title: `Practice: ${topic}`, kind: 'practice', audience: 'team', starts_at: at(date, 15, 15), ends_at: at(date, 16, 45), location: 'Library annex', agenda: `Warm-up (10 min)\nWorkshop: ${topic} (25 min)\nEvent groups (45 min)\nOne thing you improved (10 min)`, minutes: '', minutes_approved: false });
    if (over) for (const meeting_id of [morning, practice]) m.forEach((member_id, i) => {
      if (i === 0) return;
      // Attendance drifts up through the season.
      const chance = Math.min(.98, reliability[i] - .1 + (w + 11) * .012 - (meeting_id === practice ? .07 : 0));
      const roll = random();
      add('attendance', { meeting_id, member_id, status: roll < chance ? (roll > chance - .06 ? 'late' : 'present') : random() < .4 ? 'excused' : 'absent' });
    });
  }
  const officerDay = day(thisThursday + 5);
  add('meetings', { title: 'Officer planning meeting', kind: 'officer', audience: 'officers', starts_at: at(officerDay, 15, 15), ends_at: at(officerDay, 16, 0), location: 'Room 214', agenda: 'Larkspur Valley: open spots, forms, judges\nSpirit night plan\nWho is shadowing which officer\nAnything needing Ms. Okafor’s approval', minutes: '', minutes_approved: false });
  const lastOfficer = day(thisThursday - 16);
  add('meetings', { title: 'Officer planning meeting', kind: 'officer', audience: 'officers', starts_at: at(lastOfficer, 15, 15), ends_at: at(lastOfficer, 16, 0), location: 'Room 214', agenda: 'Copper Ridge recap\nDues follow-up', minutes: 'Agreed to run a spirit night. Priya will send dues reminders. Marcus will ask two more parents to judge.', minutes_approved: true });
  const spirit = day(24);
  add('meetings', { title: 'Spirit night at Juniper Grill', kind: 'fundraiser', audience: 'team', starts_at: at(spirit, 17, 0), ends_at: at(spirit, 20, 0), location: 'Juniper Grill', agenda: 'Mention the team when you order. Officers greet families at the door in shifts.', minutes: '', minutes_approved: false });

  /* Money */
  const drive = add('fundraisers', { name: 'Fall snack sale', goal: 300, raised: 0, starts_on: day(-75), status: 'done', approved: true, notes: 'Sold after school on Fridays with approval from the front office.' });
  const night = add('fundraisers', { name: 'Juniper Grill spirit night', goal: 400, raised: 0, starts_on: spirit, status: 'active', approved: true, notes: 'The restaurant gives back 15% of orders that mention the team.' });
  add('fundraisers', { name: 'Community speech showcase', goal: 500, raised: 0, starts_on: day(88), status: 'idea', approved: false, notes: 'Students perform their best pieces for families. Needs the auditorium and faculty approval.' });
  const duesPaid = [40, 40, 40, 40, 40, 40, 40, 40, 20, 40, 40, 0, 40, 40, 0, 40, 20, 0, 0, 40, 0, 0, 0, 0];
  students.forEach((member_id, i) => {
    const paid = duesPaid[i] ?? 0, waived = i === 14;
    add('dues', { member_id, season, amount: 40, paid, status: waived ? 'waived' : paid >= 40 ? 'paid' : paid > 0 ? 'partial' : 'unpaid', paid_on: paid ? day(-95 + i * 3) : null });
  });
  const tx = (n: number, kind: 'income' | 'expense', category: string, amount: number, description: string, tournament_id: string | null = null, fundraiser_id: string | null = null) => add('transactions', { occurred_on: day(n), kind, category, amount, description, tournament_id, fundraiser_id });
  tx(-90, 'income', 'Dues', 320, 'Dues collected in the first month'); tx(-60, 'income', 'Dues', 160, 'Dues, second collection'); tx(-28, 'income', 'Dues', 120, 'Dues, third collection');
  tx(-74, 'income', 'Fundraising', 186, 'Snack sale, week 1', null, drive); tx(-67, 'income', 'Fundraising', 157.5, 'Snack sale, week 2', null, drive);
  tx(-40, 'income', 'Donations', 100, 'Gift from a team family'); tx(-6, 'income', 'Fundraising', 120, 'Early pledges for spirit night', null, night);
  tx(-86, 'expense', 'Entry fees', 105, 'Fallen Oak, 7 entries', t1); tx(-58, 'expense', 'Entry fees', 150, 'Stones Ferry, 10 entries', t2); tx(-30, 'expense', 'Entry fees', 180, 'Copper Ridge, 12 entries', t3);
  tx(-54, 'expense', 'Travel', 38, 'Fuel, Stones Ferry', t2); tx(-26, 'expense', 'Travel', 42.5, 'Fuel, Copper Ridge', t3); tx(-76, 'expense', 'Supplies', 61.25, 'Snack sale stock'); tx(-45, 'expense', 'Supplies', 34, 'Timers and binders');
  ([['Entry fees', 150], ['Travel', 45], ['Food', 40]] as const).forEach(([category, planned]) => add('budget_lines', { tournament_id: t4, category, planned }));
  ([[t1, 105], [t2, 150], [t3, 165]] as const).forEach(([tournament_id, planned]) => add('budget_lines', { tournament_id, category: 'Entry fees', planned }));
  ([[t2, 40], [t3, 40]] as const).forEach(([tournament_id, planned]) => add('budget_lines', { tournament_id, category: 'Travel', planned }));
  add('reimbursements', { member_id: marcus, amount: 18.4, description: 'Printing ballots for the mock tournament', requested_on: day(-5), status: 'submitted', tournament_id: null });
  add('reimbursements', { member_id: sofia, amount: 26, description: 'Poster board for spirit night', requested_on: day(-12), status: 'approved', tournament_id: null });

  /* Officer desk */
  const jobs: [string, string, string[], string | null, 'none' | 'shadowing' | 'ready'][] = [
    ['President', julian, ['Runs officer meetings', 'Meets with the advisor every two weeks', 'Makes sure every job has an owner'], naomi, 'shadowing'],
    ['Vice President', amara, ['Leads one tournament trip each semester', 'Runs the mentor program', 'Fills in for the president'], ingrid, 'none'],
    ['Secretary', theo, ['Takes attendance and minutes', 'Keeps the member list current', 'Files permission forms with the advisor'], hana, 'ready'],
    ['Treasurer', priya, ['Records dues and spending', 'Gives a money report every month', 'Prepares tournament budgets'], null, 'none'],
    ['Tournament Coordinator', marcus, ['Tracks deadlines and entries', 'Recruits judges', 'Plans rides with the advisor'], owen, 'shadowing'],
    ['Fundraising Officer', sofia, ['Plans two repeatable fundraisers a year', 'Gets approval before anything is announced'], null, 'none'],
    ['Communications Officer', wesley, ['Posts reminders and results', 'Keeps the public site current', 'Checks photo permissions'], null, 'none'],
  ];
  const readyNotes = { none: '', shadowing: 'Sitting in on officer meetings this month.', ready: 'Has run two meetings alone and can edit the member list.' };
  jobs.forEach(([title, holder_id, duties, candidate_id, stage], i) => {
    const position_id = add('positions', { title, holder_id, duties, sort: i + 1 });
    add('succession', { position_id, candidate_id, stage, notes: readyNotes[stage] });
  });
  const task = (title: string, detail: string, assignee_id: string | null, due: number | null, area: string, status: 'todo' | 'doing' | 'done', priority: 'normal' | 'high' = 'normal') => add('tasks', { title, detail, assignee_id, due_on: due === null ? null : day(due), area, status, priority, created_at: at(day(-10), 16, 0) });
  task('Collect the last permission forms', 'Two were sent home, three haven’t gone out yet.', marcus, 6, 'Tournaments', 'doing', 'high');
  task('Confirm one more parent judge', 'Larkspur Valley needs a judge for every five entries.', marcus, 8, 'Tournaments', 'todo', 'high');
  task('Send dues reminders', 'Use the private list. Never post names.', priya, -2, 'Finances', 'todo', 'high');
  task('Confirm spirit night details', 'Ask Juniper Grill for the flyer and the time window.', sofia, 4, 'Fundraising', 'doing');
  task('Post Copper Ridge results', 'Ms. Okafor approves names before anything is public.', wesley, -8, 'Communications', 'done');
  task('Write the secretary handoff notes', 'How attendance, minutes and forms work, step by step.', theo, 20, 'Handoff', 'doing');
  task('Plan the mock tournament', 'Pick an event, a date and three judges.', amara, 11, 'Practice', 'todo');
  task('Draft the spring interest meeting plan', '', wesley, 25, 'Recruiting', 'todo');
  task('Update the constitution’s election section', 'Move elections to March so new officers can overlap.', julian, 30, 'Governance', 'todo');
  add('announcements', { title: 'Larkspur Valley sign-ups are open', body: 'Pick your events on the Tournaments page. Ask your partner before you enter Public Forum or Duo. Permission forms go home this Thursday.', audience: 'team', pinned: true, author_id: marcus, created_at: at(day(-3), 16, 5) });
  add('announcements', { title: 'Copper Ridge was our best tournament yet', body: 'One champion, two second places and ten entries in elimination rounds. Bring your ballots on Thursday so we can go through them together.', audience: 'team', pinned: false, author_id: julian, created_at: at(day(-20), 17, 0) });
  add('announcements', { title: 'Officers: tasks due before break', body: 'Check the task board and update anything that has changed.', audience: 'officers', pinned: false, author_id: julian, created_at: at(day(-2), 12, 0) });
  const doc = (title: string, kind: Tables['documents']['kind'], audience: 'team' | 'officers', version: string, status: Tables['documents']['status'], ago: number, body: string) => add('documents', { title, kind, audience, version, status, body, updated_on: day(-ago) });
  doc('Team constitution', 'constitution', 'team', '1.0', 'adopted', 100, 'Article 1. Name and purpose\nThis team helps students at Cedar Hollow High School learn to speak, listen and argue well.\n\nArticle 2. Membership\nAny enrolled student may join. No tryouts. Dues can be waived in private by the faculty advisor.\n\nArticle 3. Officers\nOfficers are elected for one school year. Every officer trains a successor before leaving.\n\nArticle 4. Money\nThe treasurer records every dollar. The faculty advisor approves spending and fundraisers.\n\nArticle 5. Changes\nTwo thirds of members present may change this document, with the faculty advisor’s approval.');
  doc('Team constitution, draft with March elections', 'constitution', 'officers', '1.1', 'draft', 9, 'Article 3. Officers (proposed)\nElections are held in the second week of March. New officers overlap with old ones until the last day of school.');
  doc('Tournament conduct policy', 'policy', 'team', '1.0', 'adopted', 90, 'Stay with the team or tell the advisor where you are.\nBe kind to opponents, judges and staff.\nPhones stay silent during every round, including other people’s.\nNobody leaves with a driver who isn’t on the approved list.');
  doc('Treasurer handoff notes', 'transition', 'officers', '1.0', 'draft', 15, 'Every month\n1. Record deposits the same day.\n2. Match the Finances page to the school account statement.\n3. Print the treasurer report for the advisor.\n\nEvery season\n1. Create dues records in September.\n2. Set a budget before a tournament opens.');

  /* Practice and training */
  const prep = [
    add('prep_items', { title: 'Finish both sides of the PF case', detail: 'Two contentions each, with a source for every claim.', event_id: ev.PF, tournament_id: t4, due_on: day(6) }),
    add('prep_items', { title: 'File five fresh Extemp articles', detail: 'One each on the economy, health, technology, elections and a world story.', event_id: ev.EXT, tournament_id: t4, due_on: day(9) }),
    add('prep_items', { title: 'Write one Congress bill', detail: 'Include a sponsorship speech under three minutes.', event_id: ev.CON, tournament_id: t4, due_on: day(12) }),
  ];
  [[0, amara], [1, julian]].forEach(([i, member_id]) => add('prep_done', { prep_item_id: prep[i as number], member_id: member_id as string }));
  ([[naomi, silas, 'PF', 'Crossfire questions', -14], [julian, owen, 'CON', 'Clear structure in rebuttals', -7], [caleb, dmitri, 'IMP', 'Two-minute prep plans', -7]] as const).forEach(([member_id, partner_id, e, focus, n]) => add('practice_pairs', { member_id, partner_id, event_id: ev[e], focus, practice_on: day(n) }));
  const fb = (member_id: string, e: string, source: string, n: number, score: number, strengths: string, improve: string) => add('feedback', { member_id, event_id: ev[e], source, given_on: day(n), score, strengths, improve });
  fb(julian, 'EXT', 'Copper Ridge, final round', -20, 4, 'Clear thesis and calm delivery.', 'Cite the date with every source.');
  fb(julian, 'EXT', 'Stones Ferry, round 2', -48, 3, 'Good structure.', 'Ran out of time on the third point. Plan 90 seconds each.');
  fb(caleb, 'IMP', 'Practice with Amara', -14, 3, 'Memorable opening story.', 'Say your two main points out loud before you explain them.');
  fb(caleb, 'IMP', 'Copper Ridge, round 1', -20, 3, 'Warm and easy to listen to.', 'Slow down after the first minute.');
  fb(naomi, 'PF', 'Copper Ridge, round 4', -20, 4, 'Strong questions in crossfire.', 'Weigh impacts in the summary, not only in final focus.');
  fb(jada, 'DI', 'Copper Ridge, final round', -20, 5, 'Every pause was earned.', 'Let the last line land before you step out of character.');
  fb(hana, 'INF', 'Copper Ridge, semifinal', -20, 4, 'Visual aids were simple and useful.', 'Shorten the introduction.');
  const goal = (member_id: string, title: string, progress: number, due: number | null, status: 'active' | 'met' = 'active') => add('goals', { member_id, title, progress, due_on: due === null ? null : day(due), status });
  goal(caleb, 'Speak for a full five minutes in Impromptu', 70, 20); goal(caleb, 'Give three Congress speeches in one session', 30, 45); goal(caleb, 'Attend four practices in a row', 100, null, 'met');
  goal(julian, 'Win an Extemp final', 60, 74); goal(naomi, 'Win three prelim rounds at one tournament', 65, 18); goal(jada, 'Qualify for state in Dramatic Interpretation', 80, 74); goal(hana, 'Cut the Informative introduction to 45 seconds', 50, 18);
  const skills = ['Delivery', 'Structure', 'Evidence', 'Confidence', 'Listening'];
  ([[caleb, [2, 2, 1, 2, 3], [3, 3, 2, 4, 3]], [julian, [3, 3, 4, 4, 3], [4, 5, 4, 5, 4]], [naomi, [2, 3, 3, 2, 3], [3, 3, 4, 4, 4]], [jada, [4, 3, 2, 4, 3], [5, 4, 3, 5, 4]]] as const).forEach(([member_id, before, after]) => {
    skills.forEach((skill, i) => { add('skill_ratings', { member_id, skill, rating: before[i], rated_on: day(-80) }); add('skill_ratings', { member_id, skill, rating: after[i], rated_on: day(-12) }); });
  });
  const mock = add('mocks', { name: 'Impromptu ladder', event_id: ev.IMP, held_on: day(-7), status: 'running', entrant_ids: [julian, caleb, dmitri, rafael, silas, owen] });
  ([[1, julian, caleb, 'Ms. Okafor', julian], [1, dmitri, rafael, 'Amara Lindqvist', dmitri], [1, silas, owen, 'Theo Castellan', owen], [2, julian, dmitri, 'Ms. Okafor', dmitri], [2, owen, caleb, 'Amara Lindqvist', caleb], [2, rafael, silas, 'Theo Castellan', rafael]] as const).forEach(([round, a_id, b_id, judge, winner_id]) => add('mock_rounds', { mock_id: mock, round, a_id, b_id, judge, winner_id }));
  const res = (title: string, kind: Tables['resources']['kind'], e: string | null, body: string, url = '') => add('resources', { title, kind, event_id: e ? ev[e] : null, body, url });
  res('Your first tournament, hour by hour', 'guide', null, 'Arrive early and find the team table. Check the posting for your room and speaker number. Knock only between speeches. Thank your judge. Go back to the team table after every round.');
  res('Impromptu outline', 'template', 'IMP', 'Hook\nTopic, and what it means to you\nPoint 1 with one example\nPoint 2 with one example\nSo what?\nBack to the hook');
  res('Public Forum case template', 'template', 'PF', 'Resolution\nDefinitions\nContention 1: claim, evidence, why it matters\nContention 2: claim, evidence, why it matters\nWeighing: why our impacts come first');
  res('Bill format for Congress', 'template', 'CON', 'Section 1. What the law does\nSection 2. Definitions\nSection 3. Who enforces it\nSection 4. When it starts\nSection 5. Conflicting laws are void');
  res('NSDA rules and manuals', 'link', null, 'Official event rules from the National Speech & Debate Association.', 'https://www.speechanddebate.org/');
  res('How to read a ballot', 'guide', null, 'Read the ranking last. Circle one thing the judge liked and one thing to change. Turn the change into something you can practice this week.');

  /* Public site */
  add('achievements', { title: 'Champion in Humorous Interpretation', detail: 'Copper Ridge Classic', achieved_on: saturday(-26), approved: true });
  add('achievements', { title: 'Public Forum semifinalists', detail: 'Copper Ridge Classic', achieved_on: saturday(-26), approved: true });
  add('achievements', { title: 'Ten entries in elimination rounds', detail: 'Copper Ridge Classic', achieved_on: saturday(-26), approved: false });
  add('sites', {
    published: true, headline: 'Find your voice. Use it well.', about: 'We are a student-led speech and debate team at Cedar Hollow High School. Beginners are welcome all year, and most of us had never competed before we joined.',
    recruiting: 'Come to any Thursday meeting at 7:40 AM in Room 214. You can watch first, try an event when you’re ready, and compete when you want to. Dues can be waived in private.',
    contact: 'Ask for Ms. Okafor in Room 214, or stop by the front office.', contact_approved: true, form_open: true,
    faqs: [
      { q: 'Do I need experience?', a: 'No. We teach every event from the beginning.' },
      { q: 'How much time does it take?', a: 'Two meetings on Thursdays, and about one Saturday tournament a month if you choose to compete.' },
      { q: 'What does it cost?', a: 'Dues are $40 a year and each tournament event costs about $15. If that’s a problem, the faculty advisor can help in private.' },
      { q: 'What if I’m nervous?', a: 'Most of us were. You start with small practice groups, and nobody makes you compete before you’re ready.' },
    ],
  });
  add('interests', { first_name: 'Robin', grade: 9, interests: ['Storytelling', 'Poetry'], created_at: at(day(-4), 18, 20), handled: false });
  add('interests', { first_name: 'Devon', grade: 10, interests: ['Public Forum Debate'], created_at: at(day(-11), 19, 5), handled: true });
  add('audit_log', { at: at(day(-12), 15, 40), actor: 'Renata Okafor', action: 'update', table_name: 'reimbursements', summary: 'status: submitted to approved' });
  add('audit_log', { at: at(day(-20), 16, 10), actor: 'Priya Raman', action: 'insert', table_name: 'transactions', summary: 'Dues, third collection' });
  void advisor; void t6;
  // The same total the database keeps with a trigger.
  data.fundraisers.forEach(f => { f.raised = data.transactions.filter(t => t.fundraiser_id === f.id && t.kind === 'income').reduce((a, t) => a + t.amount, 0); });

  return {
    team: {
      id: team_id, name: 'Cedar Hollow Speech and Debate', school: 'Cedar Hollow High School', city: 'Cedar Hollow', state: 'TN', slug: 'cedar-hollow', season,
      default_dues: 40, default_entry_fee: 15, default_seats: 7, attendance_goal: .8, school_approval_on: null,
    },
    data,
  };
}
export { TABLE_ORDER };
