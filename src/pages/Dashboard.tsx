import { useEffect, useState } from 'react';
import { Bars, Lines } from '../components/charts';
import { Badge, ConfirmButton, Empty, FormButton, Meter, Page, Panel, Stat, Stats } from '../components/ui';
import { href } from '../lib/router';
import { attendanceByWeek, attendanceRate, byTournament } from '../lib/stats';
import { useStore } from '../lib/store';
import { tournamentStatus } from '../lib/tournament';
import { daysUntil, fmtDay, fmtRange, fmtShort, fmtTime, money, pct, plural, relative, ymd } from '../lib/util';

function Countdown({ day }: { day: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  const [y, m, d] = day.split('-').map(Number);
  const left = Math.max(0, new Date(y, m - 1, d, 8).getTime() - now);
  const parts: [number, string][] = [[Math.floor(left / 86_400_000), 'days'], [Math.floor(left / 3_600_000) % 24, 'hours'], [Math.floor(left / 60_000) % 60, 'minutes']];
  return <div className="countdown" role="img" aria-label={parts.map(([n, u]) => `${n} ${u}`).join(', ')}>{parts.map(([n, u]) => <span key={u} aria-hidden="true"><b>{n}</b>{u}</span>)}</div>;
}

export default function Dashboard() {
  const s = useStore();
  const { data, me, team, can } = s;
  const today = ymd();
  const upcoming = data.tournaments.filter(t => t.end_date >= today && t.status !== 'completed').sort((a, b) => a.start_date.localeCompare(b.start_date));
  const next = upcoming[0];
  const meetings = data.meetings.filter(m => new Date(m.ends_at) > new Date()).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const tasks = data.tasks.filter(t => t.status !== 'done' && (can('officers.view') ? true : t.assignee_id === me.id)).sort((a, b) => Number(b.assignee_id === me.id) - Number(a.assignee_id === me.id) || (a.due_on ?? '9').localeCompare(b.due_on ?? '9'));
  const news = [...data.announcements].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.created_at.localeCompare(a.created_at));
  const everyone = can('attendance.manage');
  const rate = attendanceRate(everyone ? data.attendance : data.attendance.filter(a => a.member_id === me.id));
  const weeks = attendanceByWeek(data).filter(w => w.meeting.kind === 'meeting' || w.meeting.kind === 'practice');
  const drives = data.fundraisers.filter(f => f.status === 'active');
  const drive = drives[0];
  const trend = byTournament(data);
  const active = data.members.filter(m => m.role !== 'advisor' && m.status === 'active').length;
  const deadlines = upcoming.filter(t => t.registration_deadline >= today && t.status !== 'planning').map(t => ({ id: t.id, day: t.registration_deadline, text: `${t.name} sign-ups close`, link: href('tournaments', t.id) }))
    .concat(data.prep_items.filter(p => p.due_on >= today).map(p => ({ id: p.id, day: p.due_on, text: p.title, link: href('practice') }))).sort((a, b) => a.day.localeCompare(b.day)).slice(0, 5);
  const info = next && tournamentStatus(data, next);
  const mine = next ? data.entries.filter(e => e.tournament_id === next.id && (e.member_id === me.id || e.partner_id === me.id) && e.status !== 'dropped') : [];

  return (
    <Page title={`Hello, ${me.name.split(' ')[0]}`} intro={`${team.name}, ${team.season} season`}
      actions={can('announcements.manage') && <FormButton label="Post announcement" className="primary" fields={ANNOUNCE} initial={{ audience: 'team' }} onSave={v => s.insert('announcements', { title: v.title, body: v.body, audience: v.audience, pinned: v.pinned, author_id: me.id, created_at: new Date().toISOString() }, 'Announcement posted')} />}>
      {next && info ? (
        <section className="next" aria-label="Next competition">
          <div>
            <h2><a href={href('tournaments', next.id)}>{next.name}</a></h2>
            <p>{fmtRange(next.start_date, next.end_date)} at {next.location}</p>
            <p className="next-mine">{mine.length ? `You’re entered in ${mine.map(e => `${s.eventName(e.event_id)} (${e.status})`).join(' and ')}.` : next.status === 'open' && next.registration_deadline >= today ? `You haven’t signed up. Sign-ups close ${relative(next.registration_deadline)}.` : 'You aren’t entered in this one.'}</p>
          </div>
          <Countdown day={next.start_date} />
        </section>
      ) : <Panel><Empty>No tournament on the schedule yet.</Empty></Panel>}

      <Stats>
        <Stat label="Active members" value={active} note={`of ${data.members.filter(m => m.role !== 'advisor').length} on the list`} />
        <Stat label={everyone ? 'Team attendance' : 'Your attendance'} value={pct(rate)} note={`Goal is ${pct(team.attendance_goal)}`} />
        <Stat label="Awards this season" value={data.results.filter(r => r.award).length} note={`from ${plural(trend.length, 'tournament')}`} />
        {can('officers.view') ? <Stat label="Open tasks" value={tasks.length} note={`${tasks.filter(t => t.due_on && t.due_on < today).length} overdue`} />
          : <Stat label="Your tournament results" value={data.results.filter(r => r.member_id === me.id || r.partner_id === me.id).length} note="this season" />}
      </Stats>

      <div className="grid two">
        <Panel title="Coming up" action={<a href={href('calendar')}>Open calendar</a>}>
          <ul className="list">{meetings.slice(0, 4).map(m => (
            <li key={m.id}><div><strong>{m.title}</strong><span>{fmtDay(ymd(new Date(m.starts_at)))}, {fmtTime(m.starts_at)} in {m.location}</span></div><Badge>{relative(ymd(new Date(m.starts_at)))}</Badge></li>))}
          </ul>
        </Panel>
        <Panel title="Deadlines" action={<a href={href('tournaments')}>All tournaments</a>}>
          {deadlines.length ? <ul className="list">{deadlines.map(d => <li key={d.id}><div><strong><a href={d.link}>{d.text}</a></strong><span>{fmtDay(d.day)}</span></div><Badge tone={daysUntil(d.day) <= 3 ? 'warn' : 'plain'}>{relative(d.day)}</Badge></li>)}</ul> : <Empty>No deadlines coming up.</Empty>}
        </Panel>
        <Panel title="Announcements">
          {news.length ? <ul className="news">{news.slice(0, 5).map(a => (
            <li key={a.id}><h3>{a.title}</h3><p>{a.body}</p>
              <div className="meta">{s.nameOf(a.author_id)}, {fmtShort(ymd(new Date(a.created_at)))} {a.pinned && <Badge tone="info">Pinned</Badge>} {a.audience === 'officers' && <Badge>Officers only</Badge>}
                {can('announcements.manage') && <><button className="quiet" onClick={() => s.update('announcements', a, { pinned: !a.pinned })}>{a.pinned ? 'Unpin' : 'Pin'}</button><ConfirmButton label="Delete" aria={`Delete ${a.title}`} question={`Delete “${a.title}”? Nobody will see it any more.`} yes="Delete announcement" onYes={() => s.remove('announcements', a, 'Announcement deleted')} /></>}</div>
            </li>))}</ul> : <Empty>No announcements yet.</Empty>}
        </Panel>
        <Panel title={can('officers.view') ? 'Outstanding tasks' : 'Your tasks'} action={can('officers.view') && <a href={href('officers')}>Task board</a>}>
          {tasks.length ? <ul className="list">{tasks.slice(0, 6).map(t => (
            <li key={t.id}><div><strong>{t.title}</strong><span>{s.nameOf(t.assignee_id)}{t.due_on && `, due ${fmtShort(t.due_on)}`}</span></div>
              {t.due_on && t.due_on < today ? <Badge tone="bad">Overdue</Badge> : t.priority === 'high' && <Badge tone="warn">High</Badge>}
              <button className="quiet" aria-label={`Mark done: ${t.title}`} onClick={() => s.update('tasks', t, { status: 'done' }, 'Task done')}>Done</button></li>))}</ul> : <Empty>You’re all caught up.</Empty>}
        </Panel>
        {everyone && <Panel title="People at each meeting" action={<a href={href('attendance')}>Attendance</a>}>
          <Lines title="People at each meeting" labels={weeks.filter(w => w.meeting.kind === 'meeting').map(w => fmtShort(ymd(new Date(w.meeting.starts_at))))}
            series={[{ name: 'Morning meeting', values: weeks.filter(w => w.meeting.kind === 'meeting').map(w => w.present) }, { name: 'After-school practice', values: weeks.filter(w => w.meeting.kind === 'practice').map(w => w.present) }]} />
        </Panel>}
        <Panel title="How the team is placing" action={<a href={href('analytics')}>Analytics</a>}>
          {trend.length ? <Bars max={100} rows={trend.map(t => ({ label: t.tournament.name, value: Math.round(t.average ?? 0), note: ` ${plural(t.awards, 'award')}` }))} format={n => `${n}%`} /> : <Empty>Results appear here after the first tournament.</Empty>}
          <p className="muted">The average share of the field our entries finished ahead of.</p>
        </Panel>
        <Panel title="Fundraising" className={everyone ? 'wide' : ''} action={<a href={href('fundraising')}>Details</a>}>
          {drive ? <><Meter label={drive.name} value={drive.raised} max={drive.goal} text={`${money(drive.raised)} of ${money(drive.goal)}`} /><p className="muted">{drive.notes}</p></> : <Empty>No active fundraiser.</Empty>}
        </Panel>
      </div>
    </Page>
  );
}
const ANNOUNCE = [
  { name: 'title', label: 'Title', required: true, maxLength: 120 },
  { name: 'body', label: 'Message', type: 'textarea' as const, required: true, maxLength: 2000 },
  { name: 'audience', label: 'Who sees it', type: 'select' as const, options: [['team', 'Whole team'], ['officers', 'Officers only']] as [string, string][] },
  { name: 'pinned', label: 'Pin to the top', type: 'checkbox' as const },
];
