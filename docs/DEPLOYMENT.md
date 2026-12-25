# Putting Forensica online

There are two ways to do this. Start with the first.

- **Part A, the demo.** Fictional data only. No accounts, no approval needed, about 10 minutes.
- **Part B, a real team.** Do this only after the steps in [PRIVACY.md](PRIVACY.md).

Limits and prices here were checked in December 2026. Look at each company's site before you rely on them.

## Part A: put the demo online

1. Put this folder in a GitHub repository.
2. Make a free [Cloudflare Pages](https://pages.cloudflare.com) account and connect the repository.
3. Use `npm run build` as the build command and `dist` as the output folder.
4. Add an environment variable `NODE_VERSION` set to `22`.
5. Deploy. Each push to GitHub updates the site.

Netlify works with the same settings. Both read `public/_headers`, which adds security settings. GitHub Pages also works but ignores that file.

## Part B: set up a real team

An adult at the school should own these accounts.

### 1. Make the database

1. Create a project at [supabase.com](https://supabase.com). Save the database password in the school's password manager.
2. Open the **SQL Editor**. Run the four files in `supabase/migrations`, one at a time, in number order. Each should finish without an error.
3. **Don't run** `supabase/seed.sql` here. That's the fictional team. Use it only in a separate practice project.

### 2. Add your team

Run this in the SQL Editor with your own details:

```sql
select create_team('Team name', 'School name', 'City', 'web-name', '2026-27', 'Advisor name');
```

Copy the invite code it returns. It belongs to the faculty advisor, works once and lasts 14 days.

### 3. Set up sign-in

In Supabase, open **Authentication**.

1. Under URL settings, set the Site URL to your website's address.
2. Keep email and password sign-in on, and set the minimum password length to 10.
3. Decide how emails get sent. Supabase's built-in email is only for testing: about 2 messages an hour. For a real team, connect an email service the school approves (custom SMTP). Password resets need it.

Making an account shows nobody anything. A person sees team data only after entering an invite code.

### 4. Connect the website

1. In Supabase, open **Settings, API Keys** and copy the **publishable** key. Find the project URL in the **Connect** dialog.
2. In Cloudflare Pages, add two environment variables:
   - `VITE_SUPABASE_URL`: the project URL
   - `VITE_SUPABASE_PUBLISHABLE_KEY`: the publishable key
3. Deploy again. The demo switcher disappears and a sign-in page takes its place.

The publishable key is meant to be public, because the database rules protect the data. **Never** put the secret key or `service_role` key in the website, in GitHub or in a chat. It skips every rule.

### 5. Let people in

1. The advisor creates an account, enters their code, and opens **Team setup, Privacy** to record the date of the school's written approval. Student invites stay locked until then.
2. The advisor adds the president and other officers on **Members** and gives each one an access role.
3. Open each person's page and press **Create invite code**. Hand it over in person.

### 6. Check it before students use it

- Sign in as a general member. Make sure there's no Officer desk and no team money.
- Open the public page in a private window. Make sure it shows no names.
- Run the hand checks in [TESTING.md](TESTING.md).
- Ask the advisor to turn on two-factor sign-in for the Supabase and GitHub accounts.

## What the free plan means

| | Free plan | What to do |
|---|---|---|
| Quiet periods | A project pauses after about a week without use. Winter and summer break will do it | The owner presses Resume. Data is kept |
| Backups | None | Export the CSV files each month, or have an adult run the Supabase command-line backup |
| Space | 500 MB | Far more than one team needs |

If more schools join, or the team can't risk losing records, the paid plan adds daily backups. Compare its price with the club budget before deciding.

## Handing it to the next person

Before you graduate:

1. Make sure an adult at the school owns the GitHub, Cloudflare and Supabase accounts.
2. Walk the next person through this page and `README.md`.
3. Have them make one small change and publish it while you watch.
