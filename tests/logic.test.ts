import { describe, expect, it } from 'vitest';
import { buildDemo } from '../src/data/seed';
import { CAPABILITIES, roleCan, visibleTo } from '../src/lib/access';
import { DemoBackend, toPublic } from '../src/lib/backend';
import { parseCsv, toCsv } from '../src/lib/csv';
import { googleLink, toIcs } from '../src/lib/ics';
import { parseHash } from '../src/lib/router';
import { attendanceRate, finishScore, pairMockRound, suggestPairs } from '../src/lib/stats';
import { findProblems, tournamentStatus } from '../src/lib/tournament';
import type { Result, Role } from '../src/lib/types';
import { clock, gradeOf, newId, ordinal, sum, ymd } from '../src/lib/util';

const now = new Date(2026, 11, 25, 10);
const demo = () => buildDemo(now);
const person = (d: ReturnType<typeof demo>, role: Role) => d.data.members.find(m => m.role === role)!;
const as = (role: Role) => { const d = buildDemo(); return new DemoBackend(d, person(d, role).id); };
const open = (b: DemoBackend) => b.all.data.tournaments.find(t => t.status === 'open')!;

describe('demo data', () => {
  it('has 24 students, 17 of them active, and a tournament coming up', () => {
    const { data } = demo();
    const students = data.members.filter(m => m.role !== 'advisor');
    expect(students).toHaveLength(24);
    expect(students.filter(m => m.status === 'active')).toHaveLength(17);
    expect(data.tournaments.some(t => t.status === 'open' && t.start_date > ymd(now))).toBe(true);
  });
  it('keeps the ledger and dues in agreement', () => {
    const { data } = demo();
    expect(sum(data.transactions.filter(t => t.category === 'Dues').map(t => t.amount))).toBe(sum(data.dues.map(d => d.paid)));
  });
  it('works on any day of the year', () => {
    for (let i = 0; i < 366; i += 5) {
      const { data } = buildDemo(new Date(2027, 0, 1 + i));
      for (const t of data.tournaments) { expect(t.registration_deadline <= t.start_date && t.start_date <= t.end_date).toBe(true); expect(new Date(`${t.start_date}T12:00`).getDay()).toBe(6); }
    }
  });
});

describe('permissions', () => {
  it('keeps money away from general members', () => {
    const d = demo(), me = person(d, 'member'), seen = visibleTo(me, d.data);
    expect(seen.transactions).toHaveLength(0);
    expect(seen.dues.every(x => x.member_id === me.id)).toBe(true);
    expect(seen.audit_log).toHaveLength(0);
    expect(seen.interests).toHaveLength(0);
    expect(seen.meetings.every(m => m.audience === 'team')).toBe(true);
  });
  it('lets only the advisor approve things', () => { expect((CAPABILITIES.approve.roles as Role[])).toEqual(['advisor']); expect(roleCan('president', 'finance.manage')).toBe(false); });
  it('refuses a member’s change even if they skip the buttons', async () => {
    const b = as('member'), t = open(b);
    await expect(b.update('tournaments', t, { name: 'Hacked' })).rejects.toThrow('role');
    await expect(b.update('members', b.me, { role: 'president' })).rejects.toThrow('advisor or president');
  });
  it('stops the president from approving their own trip', async () => {
    const b = as('president'), t = b.all.data.tournaments.find(x => !x.approved)!;
    await expect(b.update('tournaments', t, { approved: true })).rejects.toThrow('faculty advisor');
    await expect(b.update('tournaments', t, { status: 'open' })).rejects.toThrow('approve');
  });
  it('shows no student names on the public page', () => {
    const d = demo(), text = JSON.stringify(toPublic(d));
    for (const m of d.data.members.slice(1)) expect(text).not.toContain(m.name);
  });
});

describe('tournaments', () => {
  it('finds the double-entry clash and the missing partner', () => {
    const { data } = demo(), t = data.tournaments.find(x => x.status === 'open')!;
    const text = findProblems(data, t).map(p => p.text).join(' ');
    expect(text).toContain('Pattern A'); expect(text).toContain('needs a partner');
    expect(findProblems(data, t).filter(p => p.severity === 'error')).toHaveLength(1);
  });
  it('checks a partner’s other events too', () => {
    const { data } = demo(), t = data.tournaments.find(x => x.status === 'open')!, pf = data.entries.find(e => e.tournament_id === t.id && e.partner_id)!;
    const ld = data.events.find(e => e.abbr === 'LD')!;
    const more = { ...data, entries: [...data.entries, { ...pf, id: newId(), member_id: pf.partner_id!, partner_id: null, event_id: ld.id }] };
    expect(findProblems(more, t).filter(p => p.memberId === pf.partner_id && p.severity === 'error')).toHaveLength(1);
  });
  it('refuses to confirm a clash or go over the limit', async () => {
    const b = as('tournament_coordinator'), t = open(b), oo = b.all.data.events.find(e => e.abbr === 'OO')!;
    const clash = b.all.data.entries.find(e => e.tournament_id === t.id && e.event_id === oo.id)!;
    await expect(b.update('entries', clash, { status: 'confirmed' })).rejects.toThrow('same time');
    await b.update('tournaments', t, { max_entries: 7 });
    const other = b.all.data.entries.find(e => e.tournament_id === t.id && e.status === 'waitlisted')!;
    await expect(b.update('entries', other, { status: 'confirmed' })).rejects.toThrow('waitlist');
  });
  it('adds a new entry to the travel list and works out judges', async () => {
    const b = as('tournament_coordinator'), t = open(b), who = b.all.data.members.find(m => m.name === 'Esme Calloway')!, sto = b.all.data.events.find(e => e.abbr === 'STO')!;
    await b.insert('entries', [{ id: newId(), team_id: t.team_id, tournament_id: t.id, event_id: sto.id, member_id: who.id, partner_id: null, status: 'requested', created_at: new Date().toISOString() }]);
    expect(b.all.data.participants.some(p => p.member_id === who.id && p.tournament_id === t.id)).toBe(true);
    const s = tournamentStatus(b.all.data, t);
    expect(s.judgesNeeded).toBe(Math.ceil((s.confirmed.length + s.requested) / 5));
  });
  it('closes sign-ups after the deadline', async () => {
    const b = as('member'), t = open(b), sto = b.all.data.events.find(e => e.abbr === 'STO')!;
    t.registration_deadline = '2020-01-01';
    await expect(b.insert('entries', [{ id: newId(), team_id: t.team_id, tournament_id: t.id, event_id: sto.id, member_id: b.me.id, partner_id: null, status: 'requested', created_at: '' }])).rejects.toThrow('deadline');
  });
});

describe('money', () => {
  it('sets the dues status from the amount paid', async () => {
    const b = as('treasurer'), d = b.all.data.dues.find(x => x.status === 'unpaid')!, now = () => b.all.data.dues.find(x => x.id === d.id)!;
    await b.update('dues', d, { paid: 15 }); expect(now().status).toBe('partial');
    await b.update('dues', now(), { paid: 40 }); expect(now().status).toBe('paid');
  });
  it('makes the advisor approve before the treasurer pays', async () => {
    const t = as('treasurer'), r = t.all.data.reimbursements.find(x => x.status === 'submitted')!;
    await expect(t.update('reimbursements', r, { status: 'approved' })).rejects.toThrow('faculty advisor');
    await expect(t.update('reimbursements', r, { status: 'paid' })).rejects.toThrow('approved');
  });
  it('adds fundraiser income to the total', async () => {
    const b = as('treasurer'), f = b.all.data.fundraisers.find(x => x.status === 'active')!;
    await b.insert('transactions', [{ id: newId(), team_id: f.team_id, occurred_on: ymd(), kind: 'income', category: 'Fundraising', amount: 25, description: 'x', tournament_id: null, fundraiser_id: f.id }]);
    expect(b.all.data.fundraisers.find(x => x.id === f.id)!.raised).toBe(f.raised + 25);
  });
});

describe('attendance and results', () => {
  const row = (status: string) => ({ id: '', team_id: '', meeting_id: '', member_id: '', status }) as never;
  it('leaves excused absences out of the percentage', () => { expect(attendanceRate([row('present'), row('late'), row('absent'), row('excused')])).toBeCloseTo(2 / 3); expect(attendanceRate([row('excused')])).toBeNull(); });
  it('scores places by the share of the field beaten', () => { const r = (place: number | null, field_size: number) => ({ place, field_size }) as Result; expect(finishScore(r(1, 20))).toBe(100); expect(finishScore(r(5, 9))).toBe(50); expect(finishScore(r(9, 9))).toBe(0); expect(finishScore(r(null, 9))).toBeNull(); expect(finishScore(r(1, 1))).toBeNull(); });
  it('accepts a live check-in code and refuses an old one', async () => {
    const b = as('member'), m = b.all.data.meetings.find(x => new Date(x.starts_at) > new Date())!;
    b.all.data.checkin_codes.push({ id: newId(), team_id: m.team_id, meeting_id: m.id, code: 'ABC234', expires_at: new Date(Date.now() + 60_000).toISOString() }, { id: newId(), team_id: m.team_id, meeting_id: m.id, code: 'ZZZ999', expires_at: '2020-01-01T00:00:00Z' });
    await expect(b.checkIn('ZZZ999')).rejects.toThrow('valid');
    expect(await b.checkIn('abc234')).toBe(m.title);
  });
});

describe('practice', () => {
  it('pairs people who share the event, once each', () => {
    const { data } = demo(), pf = data.events.find(e => e.abbr === 'PF')!, { pairs, left } = suggestPairs(data, pf.id, data.members);
    const ids = pairs.flatMap(p => [p.a.id, p.b.id]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length + left.length).toBe(data.members.filter(m => m.event_ids.includes(pf.id) && m.status !== 'inactive').length);
  });
  it('avoids mock tournament rematches and gives byes fairly', () => {
    const who = ['a', 'b', 'c', 'd', 'e'], rounds: { a_id: string; b_id: string | null; winner_id: string }[] = [];
    for (let r = 0; r < 3; r++) for (const [a_id, b_id] of pairMockRound(who, rounds)) rounds.push({ a_id, b_id, winner_id: a_id });
    const byes = rounds.filter(r => !r.b_id).map(r => r.a_id);
    expect(new Set(byes).size).toBe(3);
    const met = rounds.filter(r => r.b_id).map(r => [r.a_id, r.b_id].sort().join());
    expect(new Set(met).size).toBe(met.length);
  });
});

describe('files and dates', () => {
  it('reads back the CSV it writes', () => { const rows = [{ name: 'A, "B"', note: 'two\nlines' }]; expect(parseCsv(toCsv(rows))).toEqual(rows); });
  it('stops spreadsheet formulas in exports but leaves numbers alone', () => { expect(toCsv([{ a: '=HYPERLINK("x")', b: -5 }])).toContain(`"'=HYPERLINK(""x"")",-5`); });
  it('ends all-day calendar events on the next day, and folds long lines', () => {
    const item = { id: '1', title: 'Finals; day, two', start: '2026-12-31', end: '2026-12-31', allDay: true, notes: 'é'.repeat(200) }, ics = toIcs('T', [item]);
    expect(ics).toContain('DTEND;VALUE=DATE:20270101'); expect(ics).toContain('SUMMARY:Finals\\; day\\, two');
    expect(ics.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75)).toBe(true);
    expect(googleLink(item)).toContain('20261231%2F20270101');
  });
  it('moves grades up in July', () => { expect(gradeOf(2028, new Date(2026, 11, 1))).toBe(11); expect(gradeOf(2028, new Date(2027, 7, 1))).toBe(12); expect(gradeOf(null)).toBeNull(); });
  it('formats places and clocks', () => { expect([1, 2, 3, 11, 12, 21, 112].map(ordinal)).toEqual(['1st', '2nd', '3rd', '11th', '12th', '21st', '112th']); expect(clock(65)).toBe('1:05'); expect(clock(-5)).toBe('+0:05'); });
  it('reads page addresses', () => { expect(parseHash('#members-a-b')).toEqual({ page: 'members', id: 'a-b' }); expect(parseHash('')).toEqual({ page: 'dashboard', id: '' }); });
});
