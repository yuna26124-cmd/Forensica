import { useState } from 'react';
import { Lines } from '../components/charts';
import { Badge, ConfirmButton, DataTable, Empty, ExportButton, FormButton, Meter, Modal, Page, Panel, Stat, Stats, type Field, type Tone } from '../components/ui';
import { ROLES } from '../lib/access';
import { parseCsv } from '../lib/csv';
import { go, href } from '../lib/router';
import { attendanceRate, finishScore, resultsOf } from '../lib/stats';
import { useStore } from '../lib/store';
import type { Member, Role } from '../lib/types';
import { fmtDay, fmtShort, gradeLabel, gradeOf, mean, ordinal, pct, sentence, ymd } from '../lib/util';

const STATUS: Record<Member['status'], [string, Tone]> = { active: ['Active', 'good'], occasional: ['Occasional', 'info'], inactive: ['Inactive', 'plain'], alumni: ['Alumni', 'plain'] };
const EXPERIENCE = { new: 'New', novice: 'Novice', varsity: 'Varsity' };
export const SKILLS = ['Delivery', 'Structure', 'Evidence', 'Confidence', 'Listening'];
const pairs = (o: object) => Object.entries(o) as [string, string][];

export default function Members({ id }: { id: string }) {
  const { data } = useStore();
  const member = id && data.members.find(m => m.id === id);
  return member ? <Profile member={member} key={member.id} /> : <Directory />;
}

function useFields(member?: Member): Field[] {
  const { can, me, data } = useStore();
  const year = new Date().getFullYear() + (new Date().getMonth() >= 6 ? 1 : 0);
  const full = can('members.manage');
  const roles = pairs(ROLES).filter(([r]) => r !== 'advisor' || can('approve'));
  return [
    ...(full ? [
      { name: 'name', label: 'Name', required: true, maxLength: 80, help: 'First name and last initial is enough.' },
      { name: 'grad_year', label: 'Graduation year', type: 'number', min: year, max: year + 7, help: 'Leave blank for staff. Grade levels update themselves every summer.' },
      ...(can('roles.assign') && member?.id !== me.id ? [{ name: 'role', label: 'Access role', type: 'select', options: roles, help: 'This decides what they can see and change.' }] : []),
      { name: 'status', label: 'Membership status', type: 'select', options: pairs(Object.fromEntries(Object.entries(STATUS).map(([k, [l]]) => [k, l]))) },
    ] as Field[] : []),
    { name: 'experience', label: 'Experience', type: 'select', options: pairs(EXPERIENCE) },
    { name: 'event_ids', label: 'Preferred events', type: 'checks', options: data.events.filter(e => e.active).map(e => [e.id, e.name]) },
  ];
}

function Directory() {
  const s = useStore();
  const { data, can } = s;
  const [q, setQ] = useState(''), [status, setStatus] = useState(''), [event, setEvent] = useState(''), [grade, setGrade] = useState('');
  const fields = useFields();
  const rows = data.members.filter(m =>
    (!q || m.name.toLowerCase().includes(q.toLowerCase())) && (!status || m.status === status) && (!event || m.event_ids.includes(event)) && (!grade || String(gradeOf(m.grad_year)) === grade));
  const showRate = can('attendance.manage');
  return (
    <Page title="Members" intro="Only people on this team can see this list. It is never public."
      actions={<>
        {can('members.manage') && <ExportButton name="members" rows={() => rows.map(m => ({ name: m.name, graduation_year: m.grad_year, role: m.role, status: m.status, experience: m.experience, events: m.event_ids.map(s.eventName) }))} />}
        {can('members.manage') && <ImportMembers />}
        {can('members.manage') && <FormButton label="Add member" className="primary" fields={fields} initial={{ status: 'active', role: 'member' }} onSave={v => s.insert('members', { name: v.name, grad_year: v.grad_year, role: v.role ?? 'member', status: v.status, experience: v.experience, event_ids: v.event_ids, user_id: null, joined_on: ymd() }, `${v.name} added`)} />}
      </>}>
      <div className="filters" role="search">
        <label>Search<input id="member-search" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Name" /></label>
        <label>Status<select id="member-status" value={status} onChange={e => setStatus(e.target.value)}><option value="">All</option>{Object.entries(STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label>Grade<select id="member-grade" value={grade} onChange={e => setGrade(e.target.value)}><option value="">All</option>{[9, 10, 11, 12].map(g => <option key={g}>{g}</option>)}</select></label>
        <label>Event<select id="member-event" value={event} onChange={e => setEvent(e.target.value)}><option value="">All</option>{data.events.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
        <output>{rows.length} of {data.members.length}</output>
      </div>
      <DataTable caption="Member directory" rows={rows} start={[0, 1]} empty="No one matches those filters." columns={[
        { label: 'Name', sort: m => m.name, cell: m => <a href={href('members', m.id)}>{m.name}</a> },
        { label: 'Grade', sort: m => gradeOf(m.grad_year) ?? 99, cell: m => gradeLabel(m.grad_year) },
        { label: 'Role', sort: m => ROLES[m.role], cell: m => ROLES[m.role] },
        { label: 'Events', cell: m => m.event_ids.map(id => data.events.find(e => e.id === id)?.abbr).join(', ') || 'None yet' },
        { label: 'Experience', sort: m => Object.keys(EXPERIENCE).indexOf(m.experience), cell: m => EXPERIENCE[m.experience] },
        { label: 'Status', sort: m => m.status, cell: m => <Badge tone={STATUS[m.status][1]}>{STATUS[m.status][0]}</Badge> },
        ...(showRate ? [{ label: 'Attendance', num: true, sort: (m: Member) => attendanceRate(data.attendance.filter(a => a.member_id === m.id)) ?? -1, cell: (m: Member) => pct(attendanceRate(data.attendance.filter(a => a.member_id === m.id))) }] : []),
      ]} />
    </Page>
  );
}

function ImportMembers() {
  const s = useStore();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('name,graduation_year,experience,events\nPat Example,2030,new,Poetry; Storytelling');
  const parsed = parseCsv(text).map((r, i) => {
    const year = Number(r.graduation_year || r.grad_year), experience = (r.experience || 'new').toLowerCase();
    const wanted = (r.events ?? '').split(/[;|]/).map(e => e.trim().toLowerCase()).filter(Boolean);
    const events = wanted.map(w => s.data.events.find(e => e.name.toLowerCase() === w || e.abbr.toLowerCase() === w));
    const problems = [
      !r.name && 'name is missing', !(year >= 2000 && year <= 2100) && 'graduation year isn’t valid', !(experience in EXPERIENCE) && 'experience must be new, novice or varsity',
      events.includes(undefined) && `unknown event: ${wanted.filter((_, j) => !events[j]).join(', ')}`, r.name && s.data.members.some(m => m.name.toLowerCase() === r.name.toLowerCase()) && 'already on the list',
    ].filter(Boolean);
    return { id: String(i), name: r.name, year, experience: experience as Member['experience'], event_ids: events.flatMap(e => (e ? [e.id] : [])), problems };
  });
  const good = parsed.filter(p => !p.problems.length);
  return (
    <>
      <button onClick={() => setOpen(true)}>Import CSV</button>
      {open && <Modal wide title="Import members" onClose={() => setOpen(false)}>
        <p className="muted">Columns: name, graduation_year, experience, events. Separate events with semicolons. {!s.team.school_approval_on && <strong>School approval hasn’t been recorded, so use made-up names only.</strong>}</p>
        <div className="form">
          <div className="field"><label htmlFor="csv-file">Choose a file</label><input id="csv-file" type="file" accept=".csv,text/csv" onChange={async e => { const f = e.target.files?.[0]; if (f) setText(await f.text()); }} /></div>
          <div className="field"><label htmlFor="csv-text">Or paste rows</label><textarea id="csv-text" rows={5} value={text} onChange={e => setText(e.target.value)} /></div>
        </div>
        <DataTable caption="Import preview" rows={parsed} empty="No rows found." columns={[{ label: 'Name', cell: r => r.name || 'Blank' }, { label: 'Class of', cell: r => r.year || '' }, { label: 'Check', cell: r => (r.problems.length ? <Badge tone="bad">{r.problems.join('; ')}</Badge> : <Badge tone="good">Ready</Badge>) }]} />
        <div className="row end"><button className="primary" disabled={!good.length} onClick={async () => { if (await s.insertMany('members', good.map(g => ({ name: g.name, grad_year: g.year, experience: g.experience, event_ids: g.event_ids, role: 'member' as Role, status: 'active' as const, user_id: null, joined_on: ymd() })), `Added ${good.length} members`)) setOpen(false); }}>Import {good.length} ready {good.length === 1 ? 'row' : 'rows'}</button></div>
      </Modal>}
    </>
  );
}

function Profile({ member }: { member: Member }) {
  const s = useStore();
  const { data, me, can, team } = s;
  const self = me.id === member.id;
  const coach = can('development.view');
  const fields = useFields(member);
  const attendance = data.attendance.filter(a => a.member_id === member.id);
  const results = resultsOf(data, member.id).map(r => ({ ...r, t: data.tournaments.find(t => t.id === r.tournament_id)! })).sort((a, b) => b.t.start_date.localeCompare(a.t.start_date));
  const goals = data.goals.filter(g => g.member_id === member.id);
  const ratings = data.skill_ratings.filter(r => r.member_id === member.id);
  const feedback = data.feedback.filter(f => f.member_id === member.id).sort((a, b) => b.given_on.localeCompare(a.given_on));
  const dates = [...new Set(ratings.map(r => r.rated_on))].sort();
  const titles = data.positions.filter(p => p.holder_id === member.id).map(p => p.title);
  const seesAttendance = self || can('attendance.manage');
  const [invite, setInvite] = useState('');
  return (
    <Page title={member.name} intro={[titles.join(', ') || ROLES[member.role], gradeLabel(member.grad_year), EXPERIENCE[member.experience]].join(', ')}
      actions={<>
        <a className="button" href={href('members')}>All members</a>
        {s.mode === 'live' && can('members.manage') && !member.user_id && <button onClick={() => s.run(async () => setInvite(await s.backend.invite(member.id)))}>Create invite code</button>}
        {(self || can('members.manage')) && <FormButton label="Edit" title={`Edit ${member.name}`} className="primary" fields={fields} initial={member} onSave={v => s.update('members', member, Object.fromEntries(fields.map(f => [f.name, v[f.name]])), 'Member updated')} />}
        {can('approve') && !self && <ConfirmButton label="Remove" yes="Remove member" question={`Remove ${member.name} and delete their attendance, goals, feedback, dues, entries and results? This can’t be undone.`} onYes={async () => { const ok = await s.remove('members', member, 'Member removed'); if (ok) go('members'); return ok; }} />}
      </>}>
      {invite && <Panel><p>Invite code for {member.name}: <strong className="code">{invite}</strong>. It works once and expires in 14 days. Give it to them in person.</p></Panel>}
      <Stats>
        <Stat label="Status" value={STATUS[member.status][0]} note={`joined ${fmtShort(member.joined_on)}`} />
        {seesAttendance && <Stat label="Attendance" value={pct(attendanceRate(attendance))} note={`Goal is ${pct(team.attendance_goal)}`} />}
        <Stat label="Tournaments" value={new Set(results.map(r => r.tournament_id)).size} note="this season" />
        <Stat label="Awards" value={results.filter(r => r.award).length} note="this season" />
      </Stats>
      <div className="grid two">
        <Panel title="Preferred events"><ul className="chips">{member.event_ids.map(id => <li key={id}>{s.eventName(id)}</li>)}</ul>{!member.event_ids.length && <Empty>None chosen yet.</Empty>}</Panel>
        {(self || coach) && <Panel title="Development goals" action={<FormButton label="Add goal" fields={GOAL} onSave={v => s.insert('goals', { member_id: member.id, title: v.title, due_on: v.due_on || null, progress: v.progress ?? 0, status: 'active' }, 'Goal added')} initial={{ progress: 0 }} />}>
          {goals.length ? <ul className="stack-list">{goals.map(g => <li key={g.id}><Meter label={g.title} value={g.progress} max={100} text={g.status === 'met' ? 'Met' : `${g.progress}%${g.due_on ? `, by ${fmtShort(g.due_on)}` : ''}`} /><FormButton label="Update" aria={`Update goal: ${g.title}`} className="quiet" fields={GOAL} initial={g} onSave={v => s.update('goals', g, { title: v.title, due_on: v.due_on || null, progress: v.progress, status: v.progress >= 100 ? 'met' : 'active' }, 'Goal updated')} /></li>)}</ul> : <Empty>No goals yet. One small goal per tournament is plenty.</Empty>}
          <p className="muted">Private to {self ? 'you' : member.name.split(' ')[0]} and the coaches.</p>
        </Panel>}
        <Panel title="Competition history" className="wide">
          <DataTable caption="Competition history" rows={results} empty="No results yet." columns={[
            { label: 'Tournament', cell: r => <a href={href('tournaments', r.tournament_id)}>{r.t.name}</a> }, { label: 'Event', cell: r => s.eventName(r.event_id) },
            { label: 'Place', cell: r => (r.place ? `${ordinal(r.place)} of ${r.field_size ?? '?'}` : 'Not placed') }, { label: 'Reached', cell: r => (r.elim_round === 'none' ? 'Prelims' : sentence(r.elim_round)) }, { label: 'Award', cell: r => r.award || '' }]} />
          {results.length > 2 && <Lines title="Share of the field beaten" min={0} max={100} format={n => `${Math.round(n)}%`} height={180}
            labels={[...results].reverse().map(r => fmtShort(r.t.start_date))} series={[{ name: 'Field beaten', values: [...results].reverse().map(finishScore) }]} />}
        </Panel>
        {(self || coach) && <Panel title="Skills" action={<FormButton label={self ? 'Rate myself' : 'Rate skills'} fields={SKILLS.map(k => ({ name: k, label: k, type: 'range' as const, min: 1, max: 5, step: 1 }))} initial={Object.fromEntries(SKILLS.map(k => [k, [...ratings].sort((a, b) => b.rated_on.localeCompare(a.rated_on)).find(r => r.skill === k)?.rating ?? 3]))} intro="1 is just starting, 5 is ready to teach it." onSave={v => s.insertMany('skill_ratings', SKILLS.map(skill => ({ member_id: member.id, skill, rating: v[skill], rated_on: ymd() })), 'Skills saved')} />}>
          {dates.length ? <DataTable caption="Skill ratings" rows={SKILLS.map(k => ({ id: k, first: mean(ratings.filter(r => r.skill === k && r.rated_on === dates[0]).map(r => r.rating)), last: mean(ratings.filter(r => r.skill === k && r.rated_on === dates.at(-1)).map(r => r.rating)) }))} columns={[
            { label: 'Skill', cell: r => r.id }, { label: fmtShort(dates[0]), num: true, cell: r => r.first ?? '' }, { label: `${fmtShort(dates.at(-1)!)} `, num: true, cell: r => r.last ?? '' }, { label: 'Change', num: true, cell: r => (r.first !== null && r.last !== null ? `${r.last - r.first > 0 ? '+' : ''}${r.last - r.first}` : '') }]} /> : <Empty>No ratings yet.</Empty>}
        </Panel>}
        {(self || coach) && <Panel title="Judge and coach feedback" action={<FormButton label="Add feedback" fields={[{ name: 'event_id', label: 'Event', type: 'select', options: data.events.map(e => [e.id, e.name]) }, ...FEEDBACK]} initial={{ given_on: ymd(), score: 3, event_id: member.event_ids[0] ?? data.events[0]?.id }} onSave={v => s.insert('feedback', { member_id: member.id, event_id: v.event_id, source: v.source, given_on: v.given_on, score: v.score, strengths: v.strengths, improve: v.improve }, 'Feedback saved')} />}>
          {feedback.length ? <ul className="news">{feedback.map(f => <li key={f.id}><h3>{s.eventName(f.event_id)}: {f.source}</h3><p><strong>Keep:</strong> {f.strengths}</p><p><strong>Work on:</strong> {f.improve}</p><div className="meta">{fmtShort(f.given_on)}, {f.score} out of 5</div></li>)}</ul> : <Empty>No feedback yet. Add notes from ballots so they don’t get lost.</Empty>}
        </Panel>}
        {seesAttendance && <Panel title="Attendance history">
          <DataTable caption="Attendance history" rows={attendance.map(a => ({ ...a, m: data.meetings.find(m => m.id === a.meeting_id)! })).filter(a => a.m).sort((a, b) => b.m.starts_at.localeCompare(a.m.starts_at)).slice(0, 10)} empty="No records yet." columns={[
            { label: 'Date', cell: a => fmtDay(ymd(new Date(a.m.starts_at))) }, { label: 'Session', cell: a => sentence(a.m.kind) }, { label: 'Status', cell: a => <Badge tone={a.status === 'absent' ? 'bad' : a.status === 'present' ? 'good' : 'plain'}>{sentence(a.status)}</Badge> }]} />
        </Panel>}
      </div>
    </Page>
  );
}
const GOAL: Field[] = [{ name: 'title', label: 'Goal', required: true, maxLength: 140 }, { name: 'progress', label: 'Progress (percent)', type: 'range', min: 0, max: 100, step: 5 }, { name: 'due_on', label: 'Target date', type: 'date' }];
const FEEDBACK: Field[] = [{ name: 'source', label: 'Where it came from', required: true, help: 'For example, “Round 2 ballot” or “Thursday practice”.' }, { name: 'given_on', label: 'Date', type: 'date', required: true }, { name: 'score', label: 'Overall, 1 to 5', type: 'range', min: 1, max: 5, step: 1 }, { name: 'strengths', label: 'What to keep', type: 'textarea', rows: 2, required: true }, { name: 'improve', label: 'What to work on', type: 'textarea', rows: 2, required: true }];
