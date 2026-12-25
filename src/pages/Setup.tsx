import { Badge, DataTable, FormButton, Page, Panel, Tabs, type Field } from '../components/ui';
import { CAPABILITIES, ROLES } from '../lib/access';
import { useStore } from '../lib/store';
import type { Role } from '../lib/types';
import { clock, fmtDay, fmtTime, money, pct, sentence, ymd } from '../lib/util';

const CATEGORY = { debate: 'Debate', platform: 'Public address', limited: 'Limited prep', interp: 'Interpretation', other: 'Other' };
export default function Setup() {
  const { can } = useStore();
  return <Page title="Team setup"><Panel><Tabs label="Team setup" tabs={[{ id: 'team', label: 'Team', body: () => <TeamInfo /> }, { id: 'events', label: 'Events', body: () => <Events /> }, { id: 'access', label: 'Who can do what', body: () => <Access /> }, { id: 'privacy', label: 'Privacy', body: () => <Privacy /> }, ...(can('audit.view') ? [{ id: 'audit', label: 'Audit log', body: () => <Audit /> }] : [])]} /></Panel></Page>;
}
function TeamInfo() {
  const s = useStore();
  const t = s.team;
  const rows: [string, string][] = [['Team', t.name], ['School', `${t.school}, ${t.city}, ${t.state}`], ['Season', t.season], ['Default dues', money(t.default_dues)], ['Default entry fee', money(t.default_entry_fee)], ['Default transportation seats', String(t.default_seats)], ['Attendance goal', pct(t.attendance_goal)]];
  return <><dl className="facts">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>{s.can('team.manage') && <FormButton label="Edit team" className="primary" fields={[{ name: 'name', label: 'Team name', required: true }, { name: 'school', label: 'School', required: true }, { name: 'city', label: 'City', required: true }, { name: 'season', label: 'Season', required: true, help: 'For example 2027-28. Change this every August, then create new dues records on Finances.' }, { name: 'default_dues', label: 'Default dues ($)', type: 'number', min: 0, step: 0.01, required: true }, { name: 'default_entry_fee', label: 'Default entry fee ($)', type: 'number', min: 0, step: 0.01, required: true }, { name: 'default_seats', label: 'Transportation seats for students', type: 'number', min: 0, step: 1, required: true }, { name: 'goal', label: 'Attendance goal (percent)', type: 'range', min: 0, max: 100, step: 5 }]} initial={{ ...t, goal: Math.round(t.attendance_goal * 100) }} onSave={v => s.updateTeam({ name: v.name, school: v.school, city: v.city, season: v.season, default_dues: v.default_dues, default_entry_fee: v.default_entry_fee, default_seats: v.default_seats, attendance_goal: v.goal / 100 }, 'Team updated')} />}</>;
}
function Events() {
  const s = useStore();
  const edit = s.can('tournaments.manage');
  const fields: Field[] = [{ name: 'name', label: 'Event name', required: true, maxLength: 60 }, { name: 'abbr', label: 'Short name', required: true, maxLength: 5 }, { name: 'category', label: 'Type', type: 'select', options: Object.entries(CATEGORY) }, { name: 'entry_size', label: 'Students per entry', type: 'select', options: [['1', '1'], ['2', '2 (needs a partner)']] }, { name: 'minutes', label: 'Speaking time (minutes)', type: 'number', min: 0.5, max: 60, step: 0.5, required: true, show: v => !v.multi }, { name: 'prep', label: 'Prep time (minutes)', type: 'number', min: 0, max: 60, step: 0.5, required: true }, { name: 'grace_seconds', label: 'Grace period (seconds)', type: 'number', min: 0, max: 120, step: 5, required: true }, { name: 'description', label: 'Description for the public page', type: 'textarea', rows: 3 }];
  const clean = (v: Record<string, any>) => ({ name: v.name, abbr: v.abbr.toUpperCase(), category: v.category, entry_size: Number(v.entry_size), prep_seconds: Math.round(v.prep * 60), grace_seconds: v.grace_seconds, description: v.description, ...(v.multi ? {} : { segments: [{ label: v.label ?? 'Speech', seconds: Math.round(v.minutes * 60) }] }) }); // eslint-disable-line
  return <>
    <div className="row spread"><p className="muted">Times are from the NSDA High School Unified Manual, 2026–2027. Broadcasting isn’t an NSDA event, so its time is a placeholder.</p>{edit && <FormButton label="Add event" className="primary" fields={fields} initial={{ category: 'other', entry_size: '1', minutes: 5, prep: 0, grace_seconds: 30 }} onSave={v => s.insert('events', { ...clean(v), active: true, sort: s.data.events.length + 1 } as never, 'Event added')} />}</div>
    <DataTable caption="Events" rows={[...s.data.events].sort((a, b) => a.sort - b.sort)} columns={[{ label: 'Event', cell: e => <strong>{e.name}</strong> }, { label: 'Type', cell: e => CATEGORY[e.category] }, { label: 'Speaking', num: true, cell: e => (e.segments.length > 1 ? `${e.segments.length} parts` : clock(e.segments[0]?.seconds ?? 0)) }, { label: 'Prep', num: true, cell: e => (e.prep_seconds ? clock(e.prep_seconds) : 'None') }, { label: 'Status', cell: e => <Badge tone={e.active ? 'good' : 'plain'}>{e.active ? 'Offered' : 'Hidden'}</Badge> },
      ...(edit ? [{ label: '', cell: (e: typeof s.data.events[number]) => <div className="row tight"><FormButton label="Edit" aria={`Edit ${e.name}`} className="quiet" fields={fields} initial={{ ...e, entry_size: String(e.entry_size), multi: e.segments.length > 1, label: e.segments[0]?.label, minutes: (e.segments[0]?.seconds ?? 300) / 60, prep: e.prep_seconds / 60 }} onSave={v => s.update('events', e, clean(v) as never, 'Event updated')} /><button className="quiet" aria-label={`${e.active ? 'Hide' : 'Offer'} ${e.name}`} onClick={() => s.update('events', e, { active: !e.active }, 'Saved')}>{e.active ? 'Hide' : 'Offer'}</button></div> }] : [])]} /></>;
}
function Access() {
  const roles = Object.keys(ROLES) as Role[];
  return <div className="scroll" tabIndex={0} role="region" aria-label="Permissions by role"><table className="matrix"><caption className="sr">Permissions by role</caption><thead><tr><th scope="col">Can they…</th>{roles.map(r => <th key={r} scope="col">{ROLES[r]}</th>)}</tr></thead><tbody>{Object.entries(CAPABILITIES).map(([k, c]) => <tr key={k}><th scope="row">{c.label}</th>{roles.map(r => <td key={r}>{(c.roles as Role[]).includes(r) ? <span className="yes">Yes</span> : <span className="no">No</span>}</td>)}</tr>)}</tbody></table></div>;
}
function Privacy() {
  const s = useStore();
  const on = s.team.school_approval_on;
  return <><h3>School approval for real student information {on ? <Badge tone="good">Recorded {fmtDay(on, true)}</Badge> : <Badge tone="warn">Not recorded</Badge>}</h3>
    <p>{on ? 'Real member records and invite codes are allowed.' : 'Use fictional names only until the school and faculty advisor have approved this tool in writing.'}</p>
    {s.can('approve') && (on ? <button onClick={() => s.updateTeam({ school_approval_on: null }, 'Approval withdrawn')}>Withdraw approval</button> : s.mode === 'demo' ? <p className="muted">This demo stays fictional, so approval can’t be recorded here.</p> : <FormButton label="Record school approval" className="primary" intro="Only do this once you have written approval from the school or district." fields={[{ name: 'day', label: 'Date of the written approval', type: 'date', required: true }]} initial={{ day: ymd() }} onSave={v => s.updateTeam({ school_approval_on: v.day }, 'Approval recorded')} />)}
    <h3>What Forensica stores</h3><ul><li>Name (a first name and last initial is enough), graduation year, role and events</li><li>Attendance, sign-ups, results, goals and feedback</li><li>Dues status, visible only to that student, the advisor, the president and the treasurer</li></ul>
    <h3>What it never asks for</h3><ul><li>Home address, phone number, birthday, student ID, grades or health details</li><li>The reason for an absence</li><li>Card or bank numbers</li></ul>
    <h3>When someone leaves</h3><p>The advisor can remove a member, which deletes their records everywhere. Do this every summer for graduates.</p></>;
}
function Audit() {
  const { data } = useStore();
  return <DataTable caption="Audit log" rows={[...data.audit_log].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 200)} empty="No changes yet." columns={[{ label: 'When', cell: a => `${fmtDay(ymd(new Date(a.at)))}, ${fmtTime(a.at)}` }, { label: 'Who', cell: a => a.actor }, { label: 'What', cell: a => `${sentence(a.action)}, ${a.table_name.replace(/_/g, ' ')}` }, { label: 'Details', cell: a => a.summary }]} />;
}
