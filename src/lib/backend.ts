import type { Session } from '@supabase/supabase-js';
import { buildDemo, emptyData, TABLE_ORDER } from '../data/seed';
import { allowed, visibleTo } from './access';
import { checkRow, checkTeam, RuleError, settle } from './rules';
import { supabase } from './supabase';
import type { Data, Member, Site, Snapshot, TableName, Tables, Team } from './types';
import { newId } from './util';

/*
  The rest of the app talks to one of two backends through this interface:
  - DemoBackend keeps fictional data in the browser.
  - SupabaseBackend keeps real data in PostgreSQL.
*/
export interface PublicSite { team: Pick<Team, 'name' | 'school' | 'city' | 'state' | 'slug'>; site: Site; achievements: { title: string; detail: string; achieved_on: string }[]; events: { name: string; category: string; description: string }[] }

export interface Backend {
  mode: 'demo' | 'live';
  load(): Promise<{ me: Member; snapshot: Snapshot }>;
  insert<T extends TableName>(table: T, rows: Tables[T][]): Promise<void>;
  update<T extends TableName>(table: T, row: Tables[T], patch: Partial<Tables[T]>): Promise<void>;
  remove<T extends TableName>(table: T, row: Tables[T]): Promise<void>;
  updateTeam(patch: Partial<Team>): Promise<void>;
  checkIn(code: string): Promise<string>;
  invite(memberId: string): Promise<string>;
  submitInterest(slug: string, row: { first_name: string; grade: number; interests: string[] }): Promise<void>;
}

/* ---------- Demo ---------- */

const KEY = 'forensica-demo-v1';
const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* private window: the demo still works until the tab closes */ } };

export class DemoBackend implements Backend {
  mode = 'demo' as const;
  private snap: Snapshot;
  private meId: string;

  constructor(snapshot?: Snapshot, meId?: string) {
    let saved: Snapshot | null = null;
    try { saved = JSON.parse(read(KEY) ?? 'null'); } catch { /* damaged copy: start again */ }
    this.snap = snapshot ?? (saved?.data ? { ...saved, data: { ...emptyData(), ...saved.data } } : buildDemo());
    this.meId = meId ?? read(`${KEY}-me`) ?? '';
    if (!this.snap.data.members.some(m => m.id === this.meId)) this.meId = this.snap.data.members[1].id;
  }
  /** Read the full, unfiltered demo. Only the role switcher and tests use this. */
  get all(): Snapshot { return this.snap; }
  get me(): Member { return this.snap.data.members.find(m => m.id === this.meId) ?? this.snap.data.members[0]; }
  switchTo(memberId: string) { this.meId = memberId; write(`${KEY}-me`, memberId); }
  reset() { this.snap = buildDemo(); this.save(); }
  private save() { write(KEY, JSON.stringify(this.snap)); }
  private commit(data: Data) { this.snap = { ...this.snap, data: settle(data, newId) }; this.save(); }
  private log(action: string, table: string, summary: string, data: Data): Data {
    const watched = ['members', 'dues', 'transactions', 'reimbursements', 'tournaments', 'fundraisers', 'sites', 'teams'];
    if (!watched.includes(table)) return data;
    return { ...data, audit_log: [...data.audit_log, { id: newId(), team_id: this.snap.team.id, at: new Date().toISOString(), actor: this.me.name, action, table_name: table, summary }] };
  }

  async load() { return { me: this.me, snapshot: { team: this.snap.team, data: visibleTo(this.me, this.snap.data) } }; }

  private deny(): never { throw new RuleError('Your role doesn’t allow that change.'); }

  async insert<T extends TableName>(table: T, rows: Tables[T][]) {
    // Like the database, all rows save or none do.
    let data = this.snap.data;
    for (const row of rows) {
      if (!allowed(table, 'insert', row, this.me)) this.deny();
      const next = checkRow(table, 'insert', null, row, this.me, data);
      data = this.log('insert', table, label(next), { ...data, [table]: [...data[table], next] });
    }
    this.commit(data);
  }
  async update<T extends TableName>(table: T, row: Tables[T], patch: Partial<Tables[T]>) {
    const old = (this.snap.data[table] as Tables[T][]).find(r => r.id === row.id);
    if (!old) throw new RuleError('That record is no longer there.');
    const merged = { ...old, ...patch };
    if (!allowed(table, 'update', old, this.me) || !allowed(table, 'update', merged, this.me)) this.deny();
    const next = checkRow(table, 'update', old, merged, this.me, this.snap.data);
    const diff = Object.keys(patch).map(k => `${k}: ${show((old as never)[k])} to ${show((next as never)[k])}`).join('; ');
    this.commit(this.log('update', table, `${label(old)} (${diff})`, { ...this.snap.data, [table]: (this.snap.data[table] as Tables[T][]).map(r => (r.id === row.id ? next : r)) }));
  }
  async remove<T extends TableName>(table: T, row: Tables[T]) {
    const old = (this.snap.data[table] as Tables[T][]).find(r => r.id === row.id);
    if (!old) return;
    if (!allowed(table, 'delete', old, this.me)) this.deny();
    checkRow(table, 'delete', old, old, this.me, this.snap.data);
    let data = cascade({ ...this.snap.data, [table]: (this.snap.data[table] as Tables[T][]).filter(r => r.id !== row.id) }, row.id);
    // A removed member's name comes out of the audit log too.
    if (table === 'members') { const gone = (old as Member).name; data = { ...data, audit_log: data.audit_log.map(a => ({ ...a, actor: a.actor === gone ? 'Former member' : a.actor, summary: a.summary.replaceAll(gone, 'Former member') })) }; }
    this.commit(this.log('delete', table, table === 'members' ? 'Former member' : label(old), data));
  }
  async updateTeam(patch: Partial<Team>) {
    const next = { ...this.snap.team, ...patch };
    checkTeam(this.snap.team, next, this.me);
    this.snap = { ...this.snap, team: next };
    this.commit(this.log('update', 'teams', Object.keys(patch).join(', '), this.snap.data));
  }
  async checkIn(code: string) {
    const hit = this.snap.data.checkin_codes.find(c => c.code === code.trim().toUpperCase());
    if (!hit || new Date(hit.expires_at) < new Date()) throw new RuleError('That code isn’t valid any more. Ask the officer for the current one.');
    const meeting = this.snap.data.meetings.find(m => m.id === hit.meeting_id)!;
    const late = Date.now() > new Date(meeting.starts_at).getTime() + 10 * 60_000 && Date.now() < new Date(meeting.ends_at).getTime();
    const row = { id: newId(), team_id: this.snap.team.id, meeting_id: meeting.id, member_id: this.me.id, status: late ? 'late' as const : 'present' as const };
    const had = this.snap.data.attendance.find(a => a.meeting_id === meeting.id && a.member_id === this.me.id);
    if (had?.status === 'present' || had?.status === 'late') return meeting.title;
    this.commit({ ...this.snap.data, attendance: [...this.snap.data.attendance.filter(a => a !== had), row] });
    return meeting.title;
  }
  async invite(): Promise<string> { throw new RuleError('Invites work once the app is connected to a real database.'); }
  async submitInterest(_slug: string, row: { first_name: string; grade: number; interests: string[] }) {
    if (!this.snap.data.sites[0]?.form_open) throw new RuleError('The form is closed right now.');
    this.commit({ ...this.snap.data, interests: [...this.snap.data.interests, { ...row, id: newId(), team_id: this.snap.team.id, created_at: new Date().toISOString(), handled: false }] });
  }
  publicSite(): PublicSite | null { const s = this.snap.data.sites[0]; return s?.published ? toPublic(this.snap) : null; }
}

const show = (v: unknown) => (v === null || v === undefined || v === '' ? 'empty' : typeof v === 'object' ? 'list' : String(v).slice(0, 60));
const label = (row: object) => { const r = row as Record<string, unknown>; return String(r.name ?? r.title ?? r.description ?? 'record').slice(0, 80); };

/** Deleting something also deletes what only made sense with it, as the database does. */
function cascade(data: Data, id: string): Data {
  const out = { ...data } as Record<TableName, object[]>;
  const owners = ['member_id', 'tournament_id', 'event_id', 'meeting_id', 'position_id', 'prep_item_id', 'mock_id', 'a_id'];
  const keepButClear = ['partner_id', 'holder_id', 'candidate_id', 'assignee_id', 'author_id', 'winner_id', 'fundraiser_id', 'b_id'];
  const clearInstead: Partial<Record<TableName, string[]>> = { transactions: ['tournament_id'], reimbursements: ['tournament_id'], prep_items: ['tournament_id', 'event_id'], resources: ['event_id'] };
  for (const t of TABLE_ORDER) {
    out[t] = out[t].filter(r => !owners.some(k => (r as Record<string, unknown>)[k] === id && !clearInstead[t]?.includes(k)))
      .map(r => {
        const hits = [...keepButClear, ...(clearInstead[t] ?? [])].filter(k => (r as Record<string, unknown>)[k] === id);
        return hits.length ? { ...r, ...Object.fromEntries(hits.map(k => [k, null])) } : r;
      });
  }
  const done = out as unknown as Data;
  return { ...done, mocks: done.mocks.map(m => (m.entrant_ids.includes(id) ? { ...m, entrant_ids: m.entrant_ids.filter(x => x !== id) } : m)) };
}

export function toPublic(s: Snapshot): PublicSite {
  const { name, school, city, state, slug } = s.team;
  const site = s.data.sites[0];
  return {
    team: { name, school, city, state, slug }, site: { ...site, contact: site.contact_approved ? site.contact : '' },
    achievements: s.data.achievements.filter(a => a.approved).map(({ title, detail, achieved_on }) => ({ title, detail, achieved_on })),
    events: s.data.events.filter(e => e.active).map(({ name, category, description }) => ({ name, category, description })),
  };
}

/* ---------- Supabase ---------- */

/** Database errors in words a student can act on. Our own trigger messages pass straight through. */
function explain(e: { message: string; code?: string }): Error {
  if (e.code === 'P0001') return new Error(e.message);
  if (e.code === '42501') return new Error('Your role doesn’t allow that change.');
  if (e.code === '23505') return new Error('That already exists.');
  if (e.code === '23514' || e.code === '23502' || e.code === '22P02') return new Error('Something in the form isn’t valid. Check the values and try again.');
  if (/fetch/i.test(e.message)) return new Error('Can’t reach the server. Check your connection and try again.');
  return new Error(e.message);
}

export class SupabaseBackend implements Backend {
  mode = 'live' as const;
  private teamId = '';
  constructor(private session: Session) {}

  async load() {
    const mine = await supabase!.from('members').select('*').eq('user_id', this.session.user.id).order('joined_on').limit(1);
    if (mine.error) throw explain(mine.error);
    if (!mine.data.length) throw new NoTeamError();
    const me = mine.data[0] as Member;
    this.teamId = me.team_id;
    const team = await supabase!.from('teams').select('*').eq('id', me.team_id).single();
    if (team.error) throw explain(team.error);
    // One request for everything this person may see. The database applies row-level security to each table.
    const all = await supabase!.rpc('load_team', { p_team: me.team_id });
    if (all.error) throw explain(all.error);
    return { me, snapshot: { team: team.data as Team, data: { ...emptyData(), ...(all.data as Data) } } };
  }
  async insert<T extends TableName>(table: T, rows: Tables[T][]) {
    const r = await supabase!.from(table).insert(rows as never);
    if (r.error) throw explain(r.error);
  }
  async update<T extends TableName>(table: T, row: Tables[T], patch: Partial<Tables[T]>) {
    const r = await supabase!.from(table).update(patch as never).eq('id', row.id).select('id');
    if (r.error) throw explain(r.error);
    if (!r.data.length) throw new Error('Your role doesn’t allow that change.');
  }
  async remove<T extends TableName>(table: T, row: Tables[T]) {
    const r = await supabase!.from(table).delete().eq('id', row.id).select('id');
    if (r.error) throw explain(r.error);
    if (!r.data.length) throw new Error('Your role doesn’t allow that change.');
  }
  async updateTeam(patch: Partial<Team>) {
    const r = await supabase!.from('teams').update(patch).eq('id', this.teamId).select('id');
    if (r.error) throw explain(r.error);
    if (!r.data.length) throw new Error('Your role doesn’t allow that change.');
  }
  private async rpc(name: string, args: object) {
    const r = await supabase!.rpc(name, args);
    if (r.error) throw explain(r.error);
    return r.data;
  }
  checkIn(code: string) { return this.rpc('check_in', { p_code: code.trim().toUpperCase() }) as Promise<string>; }
  invite(memberId: string) { return this.rpc('create_invite', { p_member: memberId }) as Promise<string>; }
  async submitInterest(slug: string, row: { first_name: string; grade: number; interests: string[] }) { await submitInterestLive(slug, row); }
}

export class NoTeamError extends Error {}

export async function submitInterestLive(slug: string, row: { first_name: string; grade: number; interests: string[] }) {
  const r = await supabase!.rpc('submit_interest', { p_slug: slug, p_first_name: row.first_name, p_grade: row.grade, p_interests: row.interests });
  if (r.error) throw explain(r.error);
}
export async function fetchPublicSite(slug: string): Promise<PublicSite | null> {
  const r = await supabase!.rpc('public_site', { p_slug: slug });
  if (r.error) throw explain(r.error);
  return r.data as PublicSite | null;
}
export async function claimInvite(code: string) {
  const r = await supabase!.rpc('claim_invite', { p_code: code.trim().toUpperCase() });
  if (r.error) throw explain(r.error);
}
