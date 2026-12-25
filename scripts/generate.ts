/* Run with `npm run generate` after changing access.ts, default-events.ts, seed.ts or guide.ts. */
import { writeFileSync } from 'node:fs';
import { DEFAULT_EVENTS } from '../src/data/default-events';
import { GUIDE } from '../src/data/guide';
import { buildDemo, TABLE_ORDER } from '../src/data/seed';
import { CAPABILITIES, ROLES, RULES } from '../src/lib/access';
import type { Role } from '../src/lib/types';

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const banner = (from: string) => `-- Made by \`npm run generate\` from ${from}. Don't edit this file by hand.\n\n`;

/* Access rules */
const part = (p: string) =>
  p === 'team' ? 'team_id in (select private.my_teams())'
    : p.startsWith('cap:') ? `team_id in (select private.teams_with(${q(p.slice(4))}))`
      : p.startsWith('own:') ? `${p.slice(4)} in (select private.my_members())`
        : `${p.split('=')[0]} = ${q(p.split('=')[1])}`;
const rule = (alternatives: string[]) => alternatives.map(a => `(${a.split('&').map(part).join(' and ')})`).join('\n    or ');

let access = banner('src/lib/access.ts') + `create schema if not exists private;
grant usage on schema private to authenticated;

create table private.role_capabilities (role text not null, capability text not null, primary key (role, capability));
insert into private.role_capabilities values
${Object.entries(CAPABILITIES).flatMap(([cap, { roles }]) => roles.map(r => `  (${q(r)}, ${q(cap)})`)).join(',\n')};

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
`;
for (const table of TABLE_ORDER) {
  const r = RULES[table];
  access += `\nalter table public.${table} enable row level security;\ncreate policy "${table} select" on public.${table} for select to authenticated using (\n    ${rule(r.select)});\n`;
  if (r.insert.length) access += `create policy "${table} insert" on public.${table} for insert to authenticated with check (\n    ${rule(r.insert)});\n`;
  if (r.update.length) access += `create policy "${table} update" on public.${table} for update to authenticated using (\n    ${rule(r.update)})\n  with check (\n    ${rule(r.update)});\n`;
  if (r.delete.length) access += `create policy "${table} delete" on public.${table} for delete to authenticated using (\n    ${rule(r.delete)});\n`;
}
access += `
-- Everything one person may see, in one request. It runs with their own permissions.
create function public.load_team(p_team uuid) returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
${TABLE_ORDER.map(t => `    ${q(t)}, (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.${t} t where t.team_id = p_team)`).join(',\n')}
  )
$$;
revoke all on function public.load_team(uuid) from public, anon;
grant execute on function public.load_team(uuid) to authenticated;

-- Events copied into every new team.
create table private.default_events (sort int primary key, spec jsonb not null);
insert into private.default_events values
${DEFAULT_EVENTS.map((e, i) => `  (${i + 1}, ${q(JSON.stringify(e))})`).join(',\n')};
`;
writeFileSync('supabase/migrations/0002_access.sql', access);

/* Fictional data */
const demo = buildDemo();
let seed = banner('src/data/seed.ts') + `-- Fictional demonstration data. Everything here is made up. Don't load it into a team's real database.\n\nbegin;\n`;
const put = (table: string, rows: object[]) => { if (rows.length) seed += `insert into public.${table} select * from jsonb_populate_recordset(null::public.${table}, $json$${JSON.stringify(rows)}$json$);\n`; };
put('teams', [demo.team]);
// Triggers create travel rows as entries go in, so the travel list replaces those.
const order = ['members', 'events', 'fundraisers', ...TABLE_ORDER.filter(t => !['members', 'events', 'fundraisers'].includes(t))] as typeof TABLE_ORDER;
for (const t of order) { if (t === 'participants' || t === 'audit_log') seed += `delete from public.${t} where team_id = ${q(demo.team.id)};\n`; put(t, demo.data[t]); }
writeFileSync('supabase/seed.sql', seed + 'commit;\n');

/* Beginner guide */
writeFileSync('docs/USER-GUIDE.md', `# Using Forensica

This guide is for students and teachers. You don't need to know any code. The same guide is inside the app under **Guide**.

${GUIDE.map(g => `## ${g.title}\n\n${g.what}\n\n**Try it**\n\n${g.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}\n\n**How it works**\n\n${g.how}\n`).join('\n')}
## Who can do what

| | ${Object.values(ROLES).join(' | ')} |
|---|${Object.keys(ROLES).map(() => '---').join('|')}|
${Object.values(CAPABILITIES).map(c => `| ${c.label} | ${(Object.keys(ROLES) as Role[]).map(r => ((c.roles as Role[]).includes(r) ? 'Yes' : '')).join(' | ')} |`).join('\n')}
`);
console.log('Wrote 0002_access.sql, seed.sql and USER-GUIDE.md');
