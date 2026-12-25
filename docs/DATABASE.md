# Database guide

Forensica uses PostgreSQL, hosted by Supabase. A database is a set of tables, and a table is like a spreadsheet: columns are facts, rows are records.

## The three big ideas

**1. Every row belongs to a team.** Each table has a `team_id`. That's how one copy of Forensica can serve many schools. Links between tables include the team, so a row at one school can't point to a student at another.

**2. The database decides who sees what.** Row-level security (RLS) checks every row before it leaves the database. If a general member asks for the ledger, they get zero rows, even if they skip the website and ask the database directly.

**3. There's one rule book.** `src/lib/access.ts` lists the rules. `npm run generate` writes them into `0002_access.sql`. The website and the database can't drift apart, because `npm run test:db` compares them person by person.

## Tables

| Table | One row is | Who can see it |
|---|---|---|
| `teams` | A school's team and its settings | The team |
| `members` | A person on the team | The team |
| `events` | An event, with its speech times | The team |
| `goals`, `skill_ratings`, `feedback` | A student's development | That student, advisor, president, vice president |
| `tournaments`, `tournament_events` | A tournament, and each event it offers | The team |
| `entries` | One student (and partner) in one event | The team |
| `participants` | A student's ride, permission form status and attendance for a trip | That student and tournament managers |
| `judges` | A judge for a tournament | Tournament managers |
| `results` | How an entry finished | The team |
| `meetings` | Anything on the calendar with a time | The team, or officers only |
| `attendance` | One person at one meeting | That person and attendance takers |
| `checkin_codes` | A 15-minute QR code | Attendance takers |
| `dues` | What one member owes for one season | That member, advisor, president, treasurer |
| `transactions` | Income or an expense | Advisor, president, treasurer |
| `budget_lines` | A planned tournament cost | The above, plus tournament managers |
| `reimbursements` | A request to be paid back | The person who asked, advisor, president, treasurer |
| `fundraisers` | A fundraiser and its total | The team |
| `tasks`, `succession` | Officer work and handoff plans | Officers (and a task's owner) |
| `positions` | A job title and its duties | The team |
| `documents`, `announcements` | A document or post | The team, or officers only |
| `prep_items`, `practice_pairs`, `mocks`, `mock_rounds`, `resources` | Practice tools | The team |
| `prep_done` | A student ticking off a prep item | That student and training managers |
| `achievements`, `sites` | Public page content | The team. Visitors get approved parts only |
| `interests` | A form response from the public page | Advisor, president, vice president, secretary |
| `audit_log` | A record of who changed something important | Advisor |

A second area called `private` holds invite codes and helper functions. The website can't read it.

## Files, in order

| File | What it does |
|---|---|
| `0001_schema.sql` | Creates the tables and limits, such as "progress is between 0 and 100" |
| `0002_access.sql` | Who can see and change each table. Made by `npm run generate` |
| `0003_rules.sql` | Checks that need more thought: approvals, clashes, waitlists, totals, the audit log |
| `0004_functions.sql` | Actions: invite, join, check in, the public page, adding a school |

## Rules the database enforces

- Sign-ups can't open until the faculty advisor approves the tournament.
- An entry can't be confirmed if the tournament is full, the student is over the event limit, or it clashes with another event in the same pattern. If two officers confirm the last spot at once, one is refused.
- Only the advisor can approve trips, fundraisers, reimbursements and public content. No one can approve their own reimbursement or change their own role.
- A fundraiser's total is always added up from the ledger.
- Students can't be invited until the advisor records school approval.
- Removing a member removes their records, and takes their name out of the audit log.

## Adding another school

The database is ready for more schools now. Each needs its own approval first. In the Supabase SQL editor, run:

```sql
select create_team('Team name', 'School name', 'City', 'web-name', '2027-28', 'Advisor name');
```

It returns an invite code for that school's advisor. `web-name` becomes the public address: `#public-web-name`.

Before inviting other schools, decide who runs the shared copy, who pays for it, and who answers a parent's privacy question. The app doesn't yet have a page for switching between teams, because each person belongs to one.

## Changing the rules later

Once a database is online, never edit a migration that has already run. Instead:

1. Change `src/lib/access.ts`, run `npm run generate`, and run `npm run test:db`.
2. Make a new file, `0005_your_change.sql`, containing only the difference: `drop policy "table action" on public.table;` followed by the new `create policy` from `0002_access.sql`. For a changed role, insert or delete the rows in `private.role_capabilities`.
3. Put `0002_access.sql` back the way it was with `git checkout supabase/migrations/0002_access.sql`, and run `npm run test:db` again.
4. Run the new file in the SQL editor.

Changes to `src/lib/rules.ts` need a matching change to the triggers in a new migration.
