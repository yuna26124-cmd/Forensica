import type { Data, Entry, Tournament } from './types';

export interface Problem { entryIds: string[]; memberId: string | null; severity: 'error' | 'warning'; text: string }

const people = (e: Entry) => [e.member_id, ...(e.partner_id ? [e.partner_id] : [])];
export const isLive = (e: Entry) => e.status === 'confirmed' || e.status === 'requested';

/**
 * Double-entry check. Tournaments run events in "patterns" (Pattern A, Pattern B). Events in the
 * same pattern happen at the same time, so nobody can be in two of them.
 */
export function findProblems(data: Data, t: Tournament): Problem[] {
  const entries = data.entries.filter(e => e.tournament_id === t.id && isLive(e));
  const pattern = new Map(data.tournament_events.filter(x => x.tournament_id === t.id).map(x => [x.event_id, x.pattern]));
  const event = (id: string) => data.events.find(e => e.id === id);
  const name = (id: string) => data.members.find(m => m.id === id)?.name ?? 'Someone';
  const out: Problem[] = [];
  for (const id of new Set(entries.flatMap(people))) {
    const mine = entries.filter(e => people(e).includes(id));
    if (mine.length > t.max_events) out.push({ entryIds: mine.map(e => e.id), memberId: id, severity: 'error', text: `${name(id)} has ${mine.length} events. This tournament allows ${t.max_events}.` });
    for (let i = 0; i < mine.length; i++) for (let j = i + 1; j < mine.length; j++) {
      const p = pattern.get(mine[i].event_id);
      if (p && p === pattern.get(mine[j].event_id)) {
        out.push({ entryIds: [mine[i].id, mine[j].id], memberId: id, severity: 'error', text: `${name(id)} is in ${event(mine[i].event_id)?.name} and ${event(mine[j].event_id)?.name}, which both run in Pattern ${p}.` });
      }
    }
  }
  for (const e of entries) {
    if (event(e.event_id)?.entry_size === 2 && !e.partner_id) out.push({ entryIds: [e.id], memberId: e.member_id, severity: 'warning', text: `${name(e.member_id)} needs a partner for ${event(e.event_id)?.name}.` });
  }
  return out;
}

/** Everything a coordinator has to line up before the bus leaves. */
export function tournamentStatus(data: Data, t: Tournament) {
  const all = data.entries.filter(e => e.tournament_id === t.id);
  const confirmed = all.filter(e => e.status === 'confirmed');
  const going = new Set(all.filter(isLive).flatMap(people));
  const people_ = data.participants.filter(p => p.tournament_id === t.id && going.has(p.member_id));
  const riders = people_.filter(p => p.transport === 'team').length;
  const judgesNeeded = t.entries_per_judge > 0 ? Math.ceil(all.filter(isLive).length / t.entries_per_judge) : 0;
  const judges = data.judges.filter(j => j.tournament_id === t.id && j.confirmed).length;
  return {
    entries: all, confirmed, going, riders, seatsLeft: t.seats - riders, undecided: people_.filter(p => p.transport === 'undecided').length,
    judgesNeeded, judges, formsSigned: people_.filter(p => p.permission === 'signed').length, formsNeeded: t.permission_required ? going.size : 0,
    waitlisted: all.filter(e => e.status === 'waitlisted').length, requested: all.filter(e => e.status === 'requested').length,
    entryCost: confirmed.length * t.fee, spotsLeft: t.max_entries - confirmed.length, problems: findProblems(data, t),
  };
}
