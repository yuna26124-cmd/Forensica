# Forensica

A website for running a high school speech and debate team: members, tournaments, attendance, money, officers, practice, results, a calendar and a public page.

It opens as a **demo with a made-up school**. Nothing in it is a real student. You can click everything, switch between roles, and reset it whenever you like.

## Try it on your computer

1. Install [Node.js](https://nodejs.org) 22 or newer.
2. Open a terminal in this folder.
3. Run `npm install`, then `npm run dev`.
4. Open the address it prints.

Use **Viewing as** at the top to become the advisor, an officer or a general member.

## Where to read next

| If you want to… | Read |
|---|---|
| Learn what every page does | [docs/USER-GUIDE.md](docs/USER-GUIDE.md) |
| Put it online for a real team | [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) |
| Get school approval | [docs/PRIVACY.md](docs/PRIVACY.md) |
| Understand the database | [docs/DATABASE.md](docs/DATABASE.md) |
| Run or add tests | [docs/TESTING.md](docs/TESTING.md) |

## How the pieces fit together

```
What you see             src/pages, src/components     React + TypeScript
        ↓
The store                src/lib/store.tsx             one place every change goes through
        ↓
A backend                src/lib/backend.ts
   demo                  fictional data in your browser
   live                  Supabase (PostgreSQL + sign-in)
        ↓
The rules                src/lib/access.ts             who may see and change what
   used by the app, and turned into database policies by `npm run generate`
```

The app has no server code of its own, so it can be hosted free as plain files. Supabase provides the database and sign-in.

| Folder | What's in it |
|---|---|
| `src/pages` | One file for each page in the sidebar |
| `src/components` | Buttons, forms, tables and charts used everywhere |
| `src/lib` | Rules and calculations |
| `src/data` | Fictional data, default events, impromptu topics, the guide |
| `supabase/migrations` | The database, in the order it's built |
| `supabase/seed.sql` | The fictional team as SQL |
| `tests`, `e2e`, `scripts/test-db.ts` | Three kinds of tests |

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs the site while you edit it |
| `npm run build` | Makes the website in `dist/` |
| `npm run build:prototype` | Packs the demo into one HTML file |
| `npm run generate` | Rebuilds the database policies, sample data and user guide |
| `npm test` | Tests the calculations and rules |
| `npm run test:db` | Tests the real database rules |
| `npm run test:e2e` | Clicks through the site like a person |

## Common changes

- **Default dues or entry fee:** Team setup in the app. No code needed.
- **Add an event:** Team setup, then Events. To change what new teams start with, edit `src/data/default-events.ts`.
- **Change what a role can do:** edit `src/lib/access.ts`, run `npm run generate`, then `npm run test:db`. For a database that's already online, follow "Changing the rules later" in [DATABASE.md](docs/DATABASE.md).
- **Colors:** the list at the top of `src/styles.css`.
- **Impromptu topics:** `src/data/topics.ts`.

## What it doesn't do

- It doesn't take payments. It only records them.
- It doesn't keep Google Calendar in sync. You export a file or add one event at a time.
- It doesn't register you on Tabroom or any other tournament site.
- It doesn't send emails or texts. Announcements appear on the dashboard.
- It doesn't store files. Link to shared documents from the resource library instead.
