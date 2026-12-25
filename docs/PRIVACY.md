# Privacy and school approval

This app would hold information about minors. **Keep using fictional names until the school says yes in writing.** This page helps you ask. It isn't legal advice.

## Ask the faculty advisor first, then the district

The advisor should own this conversation, and probably the accounts too. Ask:

1. Does the district allow a student-built tool to hold student information? Who decides?
2. Does the district need an agreement with Supabase or the website host?
3. Do parents need to consent, and how?
4. Who holds the Supabase account and password? (It should be an adult at the school, not a student.)
5. How long can records be kept, and who deletes them?
6. May student names or photos ever appear on the public page?

Laws they may bring up are FERPA (student records), COPPA (children under 13) and Tennessee's student data privacy laws. The district decides what applies.

If the answer is no, the demo is still useful for showing ideas, and the topic generator, timer and guide need no student data at all.

## What the app collects

| Collected | Why | Who sees it |
|---|---|---|
| Name (first name and last initial is enough) | To know who's who | The team |
| Graduation year, events, experience | Sign-ups and pairing | The team |
| Entries and results | Tournaments | The team |
| Attendance | Meetings | The student, attendance takers |
| Goals, skills, feedback | Coaching | The student, advisor, president, vice president |
| Dues status | Bookkeeping | The student, advisor, president, treasurer |
| Permission form status, never the form | Trips | The student, tournament managers |
| Email address and password | Signing in. Kept by Supabase, and not shown in the app | Whoever runs the Supabase account |
| First name, grade and events from the public form | Recruiting | Advisor, president, vice president, secretary |

It never asks for an address, phone number, birthday, student ID, grades, health details, reasons for absences, or card and bank numbers.

Two things to think about: officers are students too, and they can see some information about classmates, like the president seeing who has unpaid dues. If the advisor is uncomfortable with that, take `president` out of `finance.view` in `src/lib/access.ts`.

## Every summer

1. The advisor removes graduates and anyone who left (Members, open the person, Remove).
2. Delete old responses from the interest form.
3. Check every officer's access role. Take access away from people who've stepped down.
4. Hand the Supabase and GitHub accounts to the next responsible adult if needed.

## If something goes wrong

Tell the advisor right away. The advisor can pause the project in Supabase, which takes everything offline, and then follow the district's process. Don't try to fix it quietly.
