/*
  Database tests. Run with `npm run test:db`.
  Starts a throwaway PostgreSQL, applies the real migrations and the fictional data, then checks that
  the database and src/lib/access.ts agree for all 25 people on all 34 tables.
  Needs PostgreSQL 15 or newer installed. Or set DATABASE_URL to an EMPTY test database.
*/
import { execFileSync } from 'node:child_process';
import { chownSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { TABLE_ORDER } from '../src/data/seed';
import { allowed, RULES, visibleTo } from '../src/lib/access';
import { checkRow, RuleError } from '../src/lib/rules';
import type { Data, Member, TableName } from '../src/lib/types';

pg.types.setTypeParser(1700, Number); pg.types.setTypeParser(1082, String); pg.types.setTypeParser(1184, s => new Date(s).toISOString());
let passed = 0; const failures: string[] = [];
const check = (name: string, ok: boolean, detail = '') => { if (ok) passed++; else failures.push(`${name}${detail ? `: ${detail}` : ''}`); };

let url = process.env.DATABASE_URL, stop = () => {};
if (!url) {
  const root = '/usr/lib/postgresql';
  const bin = existsSync(root) ? join(root, readdirSync(root).sort((a, b) => +b - +a)[0], 'bin') : execFileSync('pg_config', ['--bindir']).toString().trim();
  const dir = mkdtempSync(join(tmpdir(), 'forensica-')), port = String(54000 + (process.pid % 900));
  // PostgreSQL refuses to run as root, which is what CI containers often use.
  const asRoot = process.getuid?.() === 0;
  if (asRoot) chownSync(dir, +execFileSync('id', ['-u', 'postgres']), +execFileSync('id', ['-g', 'postgres']));
  const run = (cmd: string, args: string[]) => execFileSync(asRoot ? 'runuser' : join(bin, cmd), asRoot ? ['-u', 'postgres', '--', join(bin, cmd), ...args] : args, { stdio: 'ignore', cwd: dir });
  run('initdb', ['-D', join(dir, 'data'), '-U', 'postgres', '-A', 'trust', '-E', 'UTF8']);
  run('pg_ctl', ['-D', join(dir, 'data'), '-o', `-p ${port} -k ${dir} -h 127.0.0.1`, '-w', '-l', join(dir, 'log'), 'start']);
  stop = () => { run('pg_ctl', ['-D', join(dir, 'data'), '-m', 'immediate', 'stop']); rmSync(dir, { recursive: true, force: true }); };
  url = `postgres://postgres@127.0.0.1:${port}/postgres`;
}
const db = new pg.Client({ connectionString: url });
const uid = (n: number) => `aaaaaaaa-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** Runs something as a signed-in person (or a visitor), then undoes it. */
async function as<T>(user: string | null, job: () => Promise<T>, keep = false): Promise<T> {
  await db.query('begin');
  try {
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [user ? JSON.stringify({ sub: user, role: 'authenticated' }) : '']);
    await db.query(`set local role ${user ? 'authenticated' : 'anon'}`);
    const out = await job();
    await db.query(keep ? 'commit' : 'rollback');
    return out;
  } catch (e) { await db.query('rollback'); throw e; }
}
const fails = async (job: Promise<unknown>) => { try { await job; return ''; } catch (e) { return (e as Error).message; } };

try {
  await db.connect();
  await db.query(readFileSync('supabase/tests/stub.sql', 'utf8'));
  for (const f of readdirSync('supabase/migrations').sort()) await db.query(readFileSync(join('supabase/migrations', f), 'utf8'));
  await db.query(readFileSync('supabase/seed.sql', 'utf8'));

  /* Link a pretend sign-in to every fictional person, and add a second school. */
  const people = (await db.query('select * from public.members order by id')).rows as Member[];
  for (let i = 0; i < people.length; i++) { await db.query('insert into auth.users values ($1)', [uid(i)]); await db.query('update public.members set user_id = $1 where id = $2', [uid(i), people[i].id]); people[i].user_id = uid(i); }
  await db.query('insert into auth.users values ($1), ($2), ($3)', [uid(900), uid(901), uid(902)]);
  const code = (await db.query(`select public.create_team('Second Team', 'Other High School', 'Elsewhere', 'other-high', '2026-27', 'Other Advisor') as code`)).rows[0].code as string;
  await as(uid(900), () => db.query('select public.claim_invite($1)', [code]), true);
  const teamA = people[0].team_id, other = (await db.query('select * from public.members where user_id = $1', [uid(900)])).rows[0] as Member;
  check('new team starts with its own events', (await as(uid(900), () => db.query('select * from public.events'))).rowCount === 14);

  const all = {} as Record<TableName, Record<string, unknown>[]>;
  for (const t of TABLE_ORDER) all[t] = (await db.query(`select * from public.${t} where team_id = $1 order by id`, [teamA])).rows;
  const data = all as unknown as Data;
  const tables = (await db.query(`select tablename, rowsecurity from pg_tables where schemaname = 'public'`)).rows;
  check('every public table has row-level security on', tables.every(t => t.rowsecurity) && tables.length === TABLE_ORDER.length + 1);

  /* 1. Reading: same rows visible in the database as in the app, for everyone. */
  for (const me of people) {
    const mine = visibleTo(me, data) as unknown as Record<TableName, { id: string }[]>;
    const got = (await as(me.user_id!, () => db.query('select public.load_team($1) as d', [teamA]))).rows[0].d as Record<TableName, { id: string }[]>;
    for (const t of TABLE_ORDER) { const a = mine[t].map(r => r.id).sort().join(), b = got[t].map(r => r.id).sort().join(); check(`read ${t} as ${me.role} ${me.name}`, a === b, `app ${mine[t].length} rows, database ${got[t].length}`); }
  }

  /* 2. Writing: try to add, change and delete a row in every table as each role. The app and database have to agree. */
  const editable: Partial<Record<TableName, Record<string, unknown>[]>> = {
    members: [{ experience: 'varsity' }, { status: 'inactive' }, { role: 'treasurer' }, { role: 'advisor' }], tournaments: [{ notes: 'x' }, { approved: true }, { status: 'open' }], entries: [{ status: 'confirmed' }, { status: 'waitlisted' }],
    participants: [{ transport: 'own' }, { permission: 'signed' }], dues: [{ paid: 10 }], reimbursements: [{ status: 'approved' }, { status: 'paid' }, { amount: 500 }], fundraisers: [{ notes: 'x' }, { approved: true }, { raised: 9999 }, { status: 'active' }], tasks: [{ status: 'done' }, { title: 'x' }],
    achievements: [{ approved: true }, { title: 'x' }], sites: [{ about: 'x' }, { contact: 'x' }, { form_open: false }], documents: [{ body: 'x' }], attendance: [{ status: 'present' }], goals: [{ progress: 5 }], meetings: [{ agenda: 'x' }], transactions: [{ amount: 1 }], announcements: [{ pinned: true }],
  };
  const roles = [...new Map(people.map(p => [p.role, p])).values(), people[9], people[17]];
  for (const me of roles) for (const t of TABLE_ORDER) {
    // Look at a few different rows, making sure to include the person's own.
    const own = all[t].filter(r => Object.values(r).includes(me.id)).slice(0, 3);
    const rows = [...new Set([...own, ...all[t].slice(0, 3), ...all[t].slice(-2)])];
    for (const row of rows) {
      for (const patch of editable[t] ?? [{}]) {
        const next = { ...row, ...patch };
        let app = allowed(t, 'update', row, me) && allowed(t, 'update', next, me);
        if (app) try { checkRow(t, 'update', row as never, next as never, me, data); } catch (e) { if (e instanceof RuleError) app = false; else throw e; }
        const keys = Object.keys(patch);
        const sql = keys.length ? `update public.${t} set ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')} where id = $1` : `update public.${t} set id = id where id = $1`;
        let real = false; try { real = (await as(me.user_id!, () => db.query(sql, [row.id, ...Object.values(patch)]))).rowCount === 1; } catch { /* refused */ }
        check(`update ${t} ${JSON.stringify(patch)} as ${me.role}`, app === real, `app says ${app}, database says ${real}, row ${row.id}`);
      }
      let app = allowed(t, 'delete', row, me); if (app) try { checkRow(t, 'delete', row as never, row as never, me, data); } catch { app = false; }
      let real = false; try { real = (await as(me.user_id!, () => db.query(`delete from public.${t} where id = $1`, [row.id]))).rowCount === 1; } catch { /* refused */ }
      check(`delete ${t} as ${me.role}`, app === real, `app says ${app}, database says ${real}`);
      // Adding: take the row out as the owner first, then try to put a copy back as this person.
      const without = { ...data, [t]: all[t].filter(r => r !== row) } as Data;
      const copy = { ...row, ...(t === 'members' ? { user_id: null } : {}) };
      let canAdd = allowed(t, 'insert', copy, me); if (canAdd) try { checkRow(t, 'insert', null, copy as never, me, without); } catch { canAdd = false; }
      if (['prep_items', 'mocks', 'positions', 'meetings', 'events', 'tournaments', 'fundraisers'].includes(t) || (t === 'members' && row.id === me.id)) continue; // removing these would take other rows along
      let added = false;
      await db.query('begin');
      try {
        await db.query(`delete from public.${t} where id = $1`, [row.id]);
        await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: me.user_id })]); await db.query('set local role authenticated');
        added = (await db.query(`insert into public.${t} select * from jsonb_populate_recordset(null::public.${t}, $1)`, [JSON.stringify([copy])])).rowCount === 1;
      } catch { /* refused */ }
      await db.query('rollback');
      check(`insert ${t} as ${me.role}`, canAdd === added, `app says ${canAdd}, database says ${added}, row ${JSON.stringify(copy).slice(0, 200)}`);
    }
  }

  /* 3. Schools can't see or touch each other. */
  for (const t of TABLE_ORDER) {
    check(`other school reads ${t}`, (await as(uid(900), () => db.query(`select 1 from public.${t} where team_id = $1`, [teamA]))).rowCount === 0);
    if (RULES[t].update.length) check(`other school changes ${t}`, (await as(uid(900), () => db.query(`update public.${t} set id = id where team_id = $1`, [teamA]))).rowCount === 0);
    check(`stranger reads ${t}`, (await as(uid(901), () => db.query(`select 1 from public.${t}`))).rowCount === 0);
    check(`visitor reads ${t}`, /permission denied/.test(await fails(as(null, () => db.query(`select 1 from public.${t}`)))));
  }
  check('a row can’t point at another school’s student', /foreign key/.test(await fails(as(uid(900), () => db.query(`insert into public.goals (team_id, member_id, title) values ($1, $2, 'x')`, [other.team_id, people[3].id])))));
  check('a row can’t move to another school', !!(await fails(as(people[0].user_id!, () => db.query('update public.tasks set team_id = $1', [other.team_id])))));

  /* 4. Special actions. */
  const advisor = people[0], president = people[1], member = people[9];
  const invited = (await db.query(`insert into public.members (team_id, name) values ($1, 'New Person') returning id`, [teamA])).rows[0].id;
  check('no student invites before school approval', /school approval/.test(await fails(as(president.user_id!, () => db.query('select public.create_invite($1)', [invited])))));
  check('president can’t record school approval', /faculty advisor/.test(await fails(as(president.user_id!, () => db.query('update public.teams set school_approval_on = current_date where id = $1', [teamA])))));
  await as(advisor.user_id!, () => db.query('update public.teams set school_approval_on = current_date where id = $1', [teamA]), true);
  check('members can’t make invites', !!(await fails(as(member.user_id!, () => db.query('select public.create_invite($1)', [invited])))));
  check('members can’t create teams', /permission denied/.test(await fails(as(member.user_id!, () => db.query(`select public.create_team('a','b','c','d-d','e','f')`)))));
  check('members can’t read invites', /permission denied/.test(await fails(as(member.user_id!, () => db.query('select * from private.invites')))));
  const invite = (await as(president.user_id!, () => db.query('select public.create_invite($1) as c', [invited]), true)).rows[0].c;
  await as(uid(901), () => db.query('select public.claim_invite($1)', [invite]), true);
  check('invite links the right person', (await db.query('select user_id from public.members where id = $1', [invited])).rows[0].user_id === uid(901));
  check('invite works once', /isn’t valid/.test(await fails(as(uid(902), () => db.query('select public.claim_invite($1)', [invite])))));
  check('nobody can link a sign-in by hand', !!(await fails(as(uid(901), () => db.query(`select set_config('forensica.claiming', 'yes', true)`).then(() => db.query('update public.members set user_id = null where id = $1', [invited]))))));

  const meeting = data.meetings.find(m => new Date(m.starts_at) > new Date())!;
  await db.query(`insert into public.checkin_codes (team_id, meeting_id, code, expires_at) values ($1, $2, 'ABC234', now() + interval '5 minutes')`, [teamA, meeting.id]);
  check('check-in works', (await as(member.user_id!, () => db.query(`select public.check_in('abc234') as t`))).rows[0].t === meeting.title);
  check('check-in from another school fails', /isn’t valid/.test(await fails(as(uid(900), () => db.query(`select public.check_in('ABC234')`)))));
  await db.query(`update public.checkin_codes set expires_at = now() - interval '1 minute'`);
  check('an old code fails', /isn’t valid/.test(await fails(as(member.user_id!, () => db.query(`select public.check_in('ABC234')`)))));
  check('members can’t mark themselves present', !!(await fails(as(member.user_id!, () => db.query(`insert into public.attendance (team_id, meeting_id, member_id, status) values ($1, $2, $3, 'present')`, [teamA, meeting.id, member.id])))));

  const site = (await as(null, () => db.query(`select public.public_site('cedar-hollow') as s`))).rows[0].s;
  const text = JSON.stringify(site);
  check('public page shows only approved achievements', site.achievements.length === data.achievements.filter(a => a.approved).length);
  check('public page names no students', people.slice(1).every(p => !text.includes(p.name)));
  await db.query('update public.sites set contact_approved = false where team_id = $1', [teamA]);
  check('unapproved contact details stay hidden', (await as(null, () => db.query(`select public.public_site('cedar-hollow') as s`))).rows[0].s.site.contact === '');
  check('interest form works', !(await fails(as(null, () => db.query(`select public.submit_interest('cedar-hollow', 'Sam', 9, array['Poetry'])`)))));
  check('interest form refuses an email', /first name only/.test(await fails(as(null, () => db.query(`select public.submit_interest('cedar-hollow', 'sam@example.com', 9, array['Poetry'])`)))));

  /* 5. Totals, the audit log and removing a person. */
  const drive = data.fundraisers.find(f => f.status === 'active')!;
  const treasurer = people.find(p => p.role === 'treasurer')!;
  await as(treasurer.user_id!, () => db.query(`insert into public.transactions (team_id, occurred_on, kind, category, amount, description, fundraiser_id) values ($1, current_date, 'income', 'Fundraising', 30, 'Test', $2)`, [teamA, drive.id]), true);
  check('fundraiser total follows income', (await db.query('select raised from public.fundraisers where id = $1', [drive.id])).rows[0].raised === drive.raised + 30);
  check('the change is in the audit log', (await as(advisor.user_id!, () => db.query(`select * from public.audit_log where actor = $1 and table_name = 'transactions' and summary = 'Test'`, [treasurer.name]))).rowCount === 1);
  check('nobody can edit the audit log', (await as(advisor.user_id!, () => db.query('delete from public.audit_log'))).rowCount === 0);
  const leaver = people.find(p => p.name === 'Silas Drummond')!;
  await as(advisor.user_id!, () => db.query('update public.members set status = $1 where id = $2', ['inactive', leaver.id]), true);
  await as(advisor.user_id!, () => db.query('delete from public.members where id = $1', [leaver.id]), true);
  let traces = 0; for (const t of TABLE_ORDER) traces += (await db.query(`select 1 from public.${t} x where to_jsonb(x)::text like any (array['%' || $1 || '%', '%Silas Drummond%'])`, [leaver.id])).rowCount!;
  check('removing a person removes every trace of them', traces === 0, `${traces} rows left`);
  const vip = people.find(p => p.name === 'Marcus Ellery')!; // someone who is a partner, an assignee and a requester
  check('officers with history can be removed', !(await fails(as(advisor.user_id!, () => db.query('delete from public.members where id = $1', [vip.id])))));

  /* 6. Two people confirming the last spot at the same moment. */
  const t4 = data.tournaments.find(t => t.status === 'open')!;
  const waiting = (await db.query(`select id from public.entries where tournament_id = $1 and status in ('requested', 'waitlisted') and event_id not in (select event_id from public.tournament_events where tournament_id = $1 and pattern = 'A') limit 2`, [t4.id])).rows;
  const confirmed = +(await db.query(`select count(*) from public.entries where tournament_id = $1 and status = 'confirmed'`, [t4.id])).rows[0].count;
  await db.query('update public.tournaments set max_entries = $2 where id = $1', [t4.id, confirmed + 1]);
  const race = await Promise.all(waiting.map(async ({ id }) => { const c = new pg.Client({ connectionString: url }); await c.connect(); try { await c.query('begin'); await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: advisor.user_id })]); await c.query('set local role authenticated'); await c.query(`update public.entries set status = 'confirmed' where id = $1`, [id]); await c.query('select pg_sleep(0.2)'); await c.query('commit'); return true; } catch { return false; } finally { await c.end(); } }));
  check('the last spot goes to one person', waiting.length === 2 && race.filter(Boolean).length === 1, JSON.stringify(race));
} catch (e) { failures.push(`Stopped early: ${(e as Error).stack}`); } finally { await db.end().catch(() => {}); stop(); }

console.log(`${passed} database checks passed, ${failures.length} failed`);
const unique = [...new Set(failures)];
for (const f of unique.slice(0, 40)) console.log(`  ✗ ${f}`);
process.exit(failures.length ? 1 : 0);
