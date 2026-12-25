import type { Attendance, Data, Member, Result } from './types';
import { mean, parseDay } from './util';

/** Late still counts as being there. Excused absences are left out, so they never hurt a student's percentage. */
export function attendanceRate(rows: Attendance[]): number | null {
  const counted = rows.filter(a => a.status !== 'excused' && a.status !== 'excuse_requested');
  return counted.length ? counted.filter(a => a.status === 'present' || a.status === 'late').length / counted.length : null;
}

/** Share of the field a student finished ahead of: 1st = 100, last = 0. Works for speech and debate alike. */
export function finishScore(r: Result): number | null {
  if (r.place === null || r.field_size === null || r.field_size < 2) return null;
  return Math.max(0, Math.round(100 * (1 - (r.place - 1) / (r.field_size - 1))));
}

export const resultsOf = (data: Data, memberId: string) => data.results.filter(r => r.member_id === memberId || r.partner_id === memberId);

export function byTournament(data: Data, results = data.results) {
  return data.tournaments
    .filter(t => results.some(r => r.tournament_id === t.id))
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
    .map(t => {
      const rs = results.filter(r => r.tournament_id === t.id);
      return {
        tournament: t, results: rs, average: mean(rs.map(finishScore).filter(x => x !== null)),
        students: new Set(rs.flatMap(r => [r.member_id, r.partner_id]).filter(Boolean)).size,
        awards: rs.filter(r => r.award).length, outrounds: rs.filter(r => r.elim_round !== 'none').length,
      };
    });
}

export function attendanceByWeek(data: Data) {
  return data.meetings.filter(m => data.attendance.some(a => a.meeting_id === m.id) && new Date(m.starts_at) <= new Date())
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    .map(m => {
      const rows = data.attendance.filter(a => a.meeting_id === m.id);
      return { meeting: m, present: rows.filter(a => a.status === 'present' || a.status === 'late').length, rate: attendanceRate(rows) };
    });
}

/**
 * Suggests practice partners. It favors a shared event, then a one-step experience gap (so a
 * beginner learns from someone just ahead), then people who haven't practiced together.
 */
export function suggestPairs(data: Data, eventId: string, present: Member[]) {
  const level = { new: 0, novice: 1, varsity: 2 };
  const pool = present.filter(m => m.status !== 'inactive' && m.status !== 'alumni' && m.role !== 'advisor' && m.event_ids.includes(eventId));
  const met = (a: string, b: string) => data.practice_pairs.filter(p => (p.member_id === a && p.partner_id === b) || (p.member_id === b && p.partner_id === a)).length;
  const options = pool.flatMap((a, i) => pool.slice(i + 1).map(b => {
    const gap = Math.abs(level[a.experience] - level[b.experience]);
    return { a, b, score: [3, 5, 1][gap] - 2 * met(a.id, b.id), gap, before: met(a.id, b.id) };
  })).sort((x, y) => y.score - x.score);
  const used = new Set<string>();
  const pairs = options.filter(o => !used.has(o.a.id) && !used.has(o.b.id) && used.add(o.a.id) && used.add(o.b.id));
  return { pairs, left: pool.filter(m => !used.has(m.id)) };
}

/** Next mock round: match people on the same number of wins who have not met yet. */
export function pairMockRound(entrants: string[], rounds: { a_id: string; b_id: string | null; winner_id: string | null }[]) {
  const wins = (id: string) => rounds.filter(r => r.winner_id === id).length;
  const byes = (id: string) => rounds.filter(r => r.b_id === null && r.a_id === id).length;
  const met = (a: string, b: string) => rounds.some(r => (r.a_id === a && r.b_id === b) || (r.a_id === b && r.b_id === a));
  const pool = [...entrants].sort((a, b) => wins(b) - wins(a));
  const out: [string, string | null][] = [];
  if (pool.length % 2) {
    // With an odd number, the lowest-ranked person who has not had a bye sits out and gets the win.
    const fewest = Math.min(...pool.map(byes));
    const i = pool.findLastIndex(id => byes(id) === fewest);
    out.push([pool.splice(i, 1)[0], null]);
  }
  // Try to avoid every rematch. If that turns out to be impossible, match by wins alone.
  let tries = 0;
  const match = (left: string[]): [string, string][] | null => {
    if (!left.length) return [];
    const [a, ...rest] = left;
    for (const b of rest) {
      if (met(a, b) || ++tries > 5000) continue;
      const more = match(rest.filter(x => x !== b));
      if (more) return [[a, b], ...more];
    }
    return null;
  };
  out.push(...(match(pool) ?? Array.from({ length: pool.length / 2 }, (_, i): [string, string] => [pool[2 * i], pool[2 * i + 1]])));
  return out;
}

export function thisSeasonStart(now = new Date()) { return parseDay(`${now.getFullYear() - (now.getMonth() >= 6 ? 0 : 1)}-07-01`); }
