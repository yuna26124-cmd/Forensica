# Testing guide

Run all three before you publish a change. GitHub runs them for you on every push (`.github/workflows/test.yml`).

| Command | Checks | Needs |
|---|---|---|
| `npm test` | Percentages, clash detection, permissions, CSV, calendar files, demo data on any date | Nothing extra |
| `npm run test:db` | The real SQL. For all 25 fictional people, it compares what the app and the database allow, on every table. Then it tries to break in: another school, a stranger, a visitor, old codes, two people taking the last spot | PostgreSQL 15 or newer |
| `npm run test:e2e` | A real browser clicking through the site, plus an accessibility scan of every page and tab in light and dark, on a computer and a phone | `npx playwright install chromium` once |

## Try it by hand

Do this after any big change. It takes about ten minutes.

1. Press **Reset demo**.
2. As a **General Member**, sign up for Larkspur Valley. Check that you can't open Officer desk and only see your own dues.
3. As the **Tournament Coordinator**, confirm that entry. Then try to confirm Jada Whitlock for Original Oratory. It should refuse, because she's already in Pattern A.
4. As the **Treasurer**, record a dues payment and see the balance change.
5. As the **Faculty advisor**, approve the District Qualifier and the waiting reimbursement. Find both in Team setup, Audit log.
6. As the **Secretary**, open QR check-in, copy the code, become a General Member, and check in.
7. Put your mouse away and use only Tab, Enter, Space, arrows and Escape.
8. Look at it on a phone, and in dark mode.

## What isn't covered

- The automatic accessibility scan catches many problems but not all. Try a screen reader (VoiceOver or NVDA) before a real launch.
- Real sign-up and password emails depend on your Supabase project. Test them with your own address after you deploy.
- A security review by the school district's technology staff.
