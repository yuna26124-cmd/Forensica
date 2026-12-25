# Using Forensica

This guide is for students and teachers. You don't need to know any code. The same guide is inside the app under **Guide**.

## Roles and permissions

Every person has one access role. The role decides which pages they see and what they can change. A job title, like Historian, is separate and doesn’t change access.

**Try it**

1. In the demo, use “Viewing as” at the top to become any person on the fictional team.
2. Watch the sidebar change. A General Member can’t open Officer desk and sees only their own dues.
3. To change someone’s role, open their page from Members and choose Edit. Only the advisor and president can do this.

**How it works**

All the rules live in one file, src/lib/access.ts. The website uses it to hide pages, and the database uses rules generated from the same file to refuse anything that isn’t allowed. Hiding a button is only a courtesy. The database check is the real lock.

## Dashboard

The first page everyone sees: the next tournament with a countdown, meetings, deadlines, announcements, tasks, attendance, results and fundraising.

**Try it**

1. Select the tournament name to open it.
2. Press Done to finish a task.
3. Officers with permission can press Post announcement.

**How it works**

Nothing is stored on the dashboard. It adds up what’s on the other pages every time it opens, so it can’t fall out of date.

## Members

The private team list, with a page for each student: events, experience, goals, skills, feedback, attendance and results.

**Try it**

1. Search or filter the list, or select a column heading to sort it.
2. Press Add member, or Import CSV to add many at once. The preview shows any row with a problem before anything is saved.
3. Open a student and press Add goal. Coaches and the student can both update progress.

**How it works**

Forensica stores a graduation year instead of a grade, so grade levels move up by themselves each summer. It never asks for a home address, phone number, birthday or student ID.

## Tournaments

Everything for one trip: events, sign-ups, partners, waitlist, forms, rides, judges, budget, registration and results.

**Try it**

1. Press Add tournament and copy the details from the invitation.
2. Set the pattern (A, B…) for each event. Events in the same pattern happen at the same time.
3. The advisor presses Approve tournament. Then change the status to Sign-ups open.
4. Students press Sign up. The coordinator confirms, waitlists or drops each request.
5. Work through “Ready to go?” until everything says Done.
6. Afterward, set the status to Completed and record results.

**How it works**

When someone confirms an entry, the app checks three things: is there room, is the student under the event limit, and are they already in something in the same pattern? If any answer is wrong, the entry isn’t confirmed and you see why.

## Attendance and QR check-in

Attendance for meetings and practices, with percentages and reports you can download.

**Try it**

1. Choose the session, mark anyone late, excused or absent, then press Mark the rest present.
2. Or press Open check-in and put the QR code on the projector. Students scan it while signed in.
3. Students can ask to be excused ahead of time. An officer decides.

**How it works**

The percentage is sessions attended divided by sessions that count. Late counts as there. Excused absences are left out completely. QR codes stop working after 15 minutes, and a new code cancels the old one.

## Finances

Dues, income, expenses, tournament budgets, reimbursements and the treasurer report. No payments happen here.

**Try it**

1. On Dues, press Record payment. This also adds the money to the ledger.
2. On Income and expenses, press Add record for everything else.
3. Anyone can ask for a reimbursement. The advisor approves it, then the treasurer marks it paid.
4. Press Download report before a meeting with the advisor.

**How it works**

Only the advisor, president and treasurer can see team money. Each student sees only their own dues. The president can look but not edit, and no one can approve their own reimbursement. Every change is written to an audit log the advisor can read.

## Fundraising

Fundraiser ideas, faculty approval, goals and progress.

**Try it**

1. Press Propose a fundraiser.
2. The advisor approves it.
3. Press Start. When the treasurer records income for that fundraiser, the bar moves.

**How it works**

The total raised is added up from the treasurer’s records. No one can type it in.

## Officer desk

The task board, job descriptions, agendas, minutes, the constitution and the plan for who takes over each job.

**Try it**

1. Add a task with an owner and a due date, and move it from To do to Done.
2. Write the agenda before a meeting and the minutes during it.
3. On Succession, choose who’s learning each job and update their stage.

**How it works**

The board warns you when one person is carrying too many open tasks. Succession counts how many jobs have someone learning them, because a team that depends on one person ends when that person graduates.

## Practice and training

Practice plans, preparation deadlines, a timer for every event, impromptu topics, partner matching, mock tournaments and a library.

**Try it**

1. On Speech timer, choose an event and press Start. Debate events list every speech and track prep time for each side.
2. On Impromptu topics, press Draw three topics, pick one and start the 7 minutes.
3. On Partners, choose an event to see suggestions.
4. On Mock tournaments, pair a round, record winners, then pair the next round.

**How it works**

The timer compares the clock with a saved end time, so it stays right even if your screen sleeps. Partner matching looks for a shared event, then someone one step ahead, then people who haven’t worked together yet.

## Analytics

Placements, awards, participation, growth and qualifications.

**Try it**

1. Choose an event at the top to filter every chart.
2. Pick a student under One student over time.
3. Move your mouse over a chart, or select it and use the arrow keys, to read each point.

**How it works**

“Field beaten” is 1 − (place − 1) ÷ (entries − 1). Fifth out of 9 is 50%. Fifth out of 41 is 90%. That lets you compare tournaments of different sizes.

## Calendar

Every date in one place, by month or week.

**Try it**

1. Press Add event, and set it to repeat weekly if you need to.
2. Press Export calendar file, then open the file to add the dates to Google, Apple or Outlook.
3. Select one event and press Add to Google Calendar to add only that one.

**How it works**

The export is a standard .ics file. It’s a copy, so if a date changes later, export it again.

## Public website

A page anyone can visit, with an about section, events, approved achievements, questions and answers, and an interest form.

**Try it**

1. The communications officer edits the text under Public website.
2. The advisor approves each achievement, the contact details and publishing.
3. Press See public page to check what visitors see.
4. New names from the interest form appear on the same page.

**How it works**

The public page can only ask the database for approved text. It has no way to request the member list. The interest form collects a first name, a grade and events, and nothing else.

## Team setup

Default dues and fees, seats, the attendance goal, the list of events, who can do what, school approval and the audit log.

**Try it**

1. Change the default dues ($40) or entry fee ($15).
2. Add your own event, or hide ones you don’t offer.
3. When the school has approved real student information, the advisor records the date.

**How it works**

In a live copy, invite codes for students don’t work until the advisor records school approval. The database checks this too.

## Who can do what

| | Faculty advisor | President | Vice President | Secretary | Treasurer | Tournament Coordinator | Fundraising Officer | Communications Officer | General Member |
|---|---|---|---|---|---|---|---|---|---|
| Change team settings | Yes | Yes |  |  |  |  |  |  |  |
| Assign roles, positions and successors | Yes | Yes |  |  |  |  |  |  |  |
| Add, edit and import members | Yes | Yes | Yes | Yes |  |  |  |  |  |
| See and write everyone’s goals and feedback | Yes | Yes | Yes |  |  |  |  |  |  |
| Run tournaments, entries and forms | Yes | Yes | Yes |  |  | Yes |  |  |  |
| Take attendance and see everyone’s | Yes | Yes | Yes | Yes |  | Yes |  |  |  |
| Schedule meetings, write minutes | Yes | Yes | Yes | Yes |  |  |  |  |  |
| Post announcements | Yes | Yes | Yes | Yes |  |  |  | Yes |  |
| Run practice plans and mock tournaments | Yes | Yes | Yes |  |  | Yes |  |  |  |
| Use the officer desk | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes |  |
| Edit the constitution and policies | Yes | Yes | Yes | Yes |  |  |  |  |  |
| See all dues and money records | Yes | Yes |  |  | Yes |  |  |  |  |
| Record dues, income and expenses | Yes |  |  |  | Yes |  |  |  |  |
| Plan fundraisers | Yes | Yes |  |  | Yes |  | Yes |  |  |
| Edit the public website | Yes | Yes |  |  |  |  |  | Yes |  |
| Give faculty approval (trips, fundraisers, reimbursements, public content) | Yes |  |  |  |  |  |  |  |  |
| See the audit log | Yes |  |  |  |  |  |  |  |  |
