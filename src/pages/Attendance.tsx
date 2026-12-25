import qrcode from 'qrcode-generator';
import { useEffect, useMemo, useState } from 'react';
import { Lines } from '../components/charts';
import { Badge, DataTable, Empty, ExportButton, Page, Panel, Stat, Stats, Tabs } from '../components/ui';
import { attendanceByWeek, attendanceRate } from '../lib/stats';
import { useStore } from '../lib/store';
import type { Attendance as Row, Meeting } from '../lib/types';
import { fmtDay, fmtShort, fmtTime, newId, pct, sentence, shortCode, ymd } from '../lib/util';

const when = (m: Meeting) => `${fmtDay(ymd(new Date(m.starts_at)))}, ${fmtTime(m.starts_at)}`;

export default function Attendance({ id }: { id: string }) {
  const { can, me, data, team } = useStore();
  const manage = can('attendance.manage');
  const mine = data.attendance.filter(a => a.member_id === me.id);
  return (
    <Page title="Attendance" intro={`The team goal is ${pct(team.attendance_goal)}. Excused absences never count against anyone.`}>
      {manage ? <Panel><Tabs label="Attendance" tabs={[{ id: 'take', label: 'Take attendance', body: () => <Take /> }, { id: 'qr', label: 'QR check-in', body: () => <Qr /> }, { id: 'report', label: 'Reports', body: () => <Report /> }]} /></Panel>
        : <Stats><Stat label="Your attendance" value={pct(attendanceRate(mine))} /><Stat label="Sessions attended" value={mine.filter(a => a.status === 'present' || a.status === 'late').length} /><Stat label="Excused" value={mine.filter(a => a.status === 'excused').length} /></Stats>}
      {me.role !== 'advisor' && <div className="grid two"><CheckIn code={id} /><Excuse /></div>}
      {!manage && <Panel title="Your history"><DataTable caption="Your attendance" empty="No records yet." rows={mine.map(a => ({ ...a, m: data.meetings.find(m => m.id === a.meeting_id)! })).filter(a => a.m).sort((a, b) => b.m.starts_at.localeCompare(a.m.starts_at))} columns={[{ label: 'Session', cell: a => a.m.title }, { label: 'Date', cell: a => when(a.m) }, { label: 'Status', cell: a => <Mark status={a.status} /> }]} /></Panel>}
    </Page>
  );
}
const Mark = ({ status }: { status: Row['status'] }) => <Badge tone={status === 'present' ? 'good' : status === 'absent' ? 'bad' : status === 'late' || status === 'excuse_requested' ? 'warn' : 'plain'}>{sentence(status)}</Badge>;

/** Meetings closest to now come first, because that's nearly always the one you want. */
function useMeetings() {
  const { data } = useStore();
  return useMemo(() => [...data.meetings].sort((a, b) => Math.abs(new Date(a.starts_at).getTime() - Date.now()) - Math.abs(new Date(b.starts_at).getTime() - Date.now())), [data.meetings]);
}
function MeetingPicker({ value, onChange, id }: { value: string; onChange(v: string): void; id: string }) {
  const list = useMeetings();
  return <label className="inline">Session<select id={id} value={value} onChange={e => onChange(e.target.value)}>{list.slice(0, 40).map(m => <option key={m.id} value={m.id}>{m.title}, {when(m)}</option>)}</select></label>;
}

function Take() {
  const s = useStore();
  const { data } = s;
  const list = useMeetings();
  const [id, setId] = useState((list.find(m => new Date(m.starts_at) <= new Date()) ?? list[0])?.id ?? '');
  if (!id) return <Empty>Add a meeting on the Calendar page first.</Empty>;
  const roster = data.members.filter(m => m.role !== 'advisor' && (m.status === 'active' || m.status === 'occasional')).sort((a, b) => a.name.localeCompare(b.name));
  const found = (memberId: string) => data.attendance.find(a => a.meeting_id === id && a.member_id === memberId);
  const mark = (member_id: string, status: string) => { const had = found(member_id); return !status ? (had ? s.remove('attendance', had) : undefined) : had ? s.update('attendance', had, { status: status as Row['status'] }) : s.insert('attendance', { meeting_id: id, member_id, status: status as Row['status'] }); };
  const unmarked = roster.filter(m => !found(m.id));
  const here = roster.filter(m => ['present', 'late'].includes(found(m.id)?.status ?? '')).length;
  return (
    <>
      <div className="row spread"><MeetingPicker id="take-meeting" value={id} onChange={setId} /><span>{here} here, {unmarked.length} not marked</span>
        <button disabled={!unmarked.length || s.busy} onClick={() => s.insertMany('attendance', unmarked.map(m => ({ meeting_id: id, member_id: m.id, status: 'present' as const })), 'Everyone else marked present')}>Mark the rest present</button></div>
      <DataTable caption="Attendance sheet" rows={roster} columns={[{ label: 'Student', cell: m => m.name }, { label: 'Status', cell: m => (
        <div className="segmented" role="group" aria-label={`Attendance for ${m.name}`}>{(['present', 'late', 'excused', 'absent'] as const).map(st => <button key={st} disabled={s.busy} aria-pressed={found(m.id)?.status === st} onClick={() => mark(m.id, found(m.id)?.status === st ? '' : st)}>{sentence(st)}</button>)}{found(m.id)?.status === 'excuse_requested' && <Badge tone="warn">Asked to be excused</Badge>}</div>) }]} />
    </>
  );
}

function Qr() {
  const s = useStore();
  const list = useMeetings();
  const [id, setId] = useState((list.find(m => new Date(m.ends_at) >= new Date()) ?? list[0])?.id ?? '');
  const live = s.data.checkin_codes.find(c => c.meeting_id === id && new Date(c.expires_at) > new Date());
  const link = live && `${location.href.split('#')[0]}#attendance-${live.code}`;
  const svg = useMemo(() => { if (!link) return ''; const q = qrcode(0, 'M'); q.addData(link); q.make(); return q.createSvgTag({ cellSize: 6, margin: 12, scalable: true }); }, [link]);
  const start = () => s.run(async () => {
    const old = s.data.checkin_codes.filter(c => c.meeting_id === id);
    for (const c of old) await s.backend.remove('checkin_codes', c);
    await s.backend.insert('checkin_codes', [{ id: newId(), team_id: s.team.id, meeting_id: id, code: shortCode(), expires_at: new Date(Date.now() + 15 * 60_000).toISOString() }]);
  }, 'Check-in is open for 15 minutes');
  if (!id) return <Empty>Add a meeting on the Calendar page first.</Empty>;
  return (
    <>
      <div className="row spread"><MeetingPicker id="qr-meeting" value={id} onChange={setId} /><button className="primary" onClick={start}>{live ? 'Make a new code' : 'Open check-in'}</button></div>
      {live ? <div className="qr"><div role="img" aria-label="QR code for check-in" dangerouslySetInnerHTML={{ __html: svg }} /><div><p>Scan the code, or type this on the Attendance page:</p><p className="code big">{live.code}</p><p className="muted">Closes at {fmtTime(live.expires_at)}. A new code replaces this one, so a photo sent to a friend stops working.</p>{s.mode === 'demo' && <p className="muted">In this demo, scanning only opens the page. To see it work, copy the code, switch to a General Member at the top and check in.</p>}</div></div>
        : <Empty>Open check-in when people start arriving, and put this screen on the projector.</Empty>}
    </>
  );
}

function CheckIn({ code }: { code: string }) {
  const s = useStore();
  const [value, setValue] = useState(code);
  useEffect(() => { if (code) setValue(code); }, [code]);
  return <Panel title="Check in"><form className="form" onSubmit={async e => { e.preventDefault(); if (await s.run(async () => { const title = await s.backend.checkIn(value); s.toast(`Checked in: ${title}`); })) setValue(''); }}>
    <div className="field"><label htmlFor="checkin-code">Code on the screen</label><input id="checkin-code" value={value} maxLength={6} autoCapitalize="characters" autoComplete="off" onChange={e => setValue(e.target.value.toUpperCase())} required /></div><div className="row"><button className="primary">I’m here</button></div></form></Panel>;
}

function Excuse() {
  const s = useStore();
  const soon = [...s.data.meetings].filter(m => new Date(m.starts_at) > new Date() && m.kind !== 'fundraiser' && !s.data.attendance.some(a => a.meeting_id === m.id && a.member_id === s.me.id)).sort((a, b) => a.starts_at.localeCompare(b.starts_at)).slice(0, 8);
  const [id, setId] = useState('');
  const chosen = soon.find(m => m.id === id)?.id ?? soon[0]?.id;
  return <Panel title="Can’t make it?">{chosen ? <form className="form" onSubmit={e => { e.preventDefault(); void s.insert('attendance', { meeting_id: chosen, member_id: s.me.id, status: 'excuse_requested' }, 'Request sent'); }}>
    <div className="field"><label htmlFor="excuse-meeting">Session</label><select id="excuse-meeting" value={chosen} onChange={e => setId(e.target.value)}>{soon.map(m => <option key={m.id} value={m.id}>{m.title}, {when(m)}</option>)}</select><small>Don’t write your reason here. If it’s personal, tell the advisor.</small></div><div className="row"><button>Ask to be excused</button></div></form> : <Empty>No upcoming sessions.</Empty>}</Panel>;
}

function Report() {
  const s = useStore();
  const { data, team } = s;
  const [kind, setKind] = useState('');
  const meetings = data.meetings.filter(m => !kind || m.kind === kind);
  const ids = new Set(meetings.map(m => m.id));
  const rows = data.members.filter(m => m.role !== 'advisor').map(m => {
    const a = data.attendance.filter(x => x.member_id === m.id && ids.has(x.meeting_id)); const n = (st: Row['status']) => a.filter(x => x.status === st).length;
    return { id: m.id, name: m.name, present: n('present'), late: n('late'), excused: n('excused'), absent: n('absent'), rate: attendanceRate(a), trips: data.participants.filter(p => p.member_id === m.id && p.attended).length };
  });
  const weeks = attendanceByWeek({ ...data, meetings });
  return (
    <>
      <div className="row spread"><label className="inline">Show<select id="report-kind" value={kind} onChange={e => setKind(e.target.value)}><option value="">All sessions</option><option value="meeting">Meetings</option><option value="practice">Practices</option></select></label>
        <div className="row"><ExportButton label="Export summary" name="attendance-summary" rows={() => rows.map(({ id: _, rate, trips, ...r }) => ({ ...r, attendance_percent: rate === null ? '' : Math.round(rate * 100), tournaments: trips }))} />
          <ExportButton label="Export every record" name="attendance-records" rows={() => data.attendance.filter(a => ids.has(a.meeting_id)).map(a => { const m = data.meetings.find(x => x.id === a.meeting_id)!; return { date: ymd(new Date(m.starts_at)), session: m.title, student: s.nameOf(a.member_id), status: a.status }; }).sort((a, b) => a.date.localeCompare(b.date))} /></div></div>
      {weeks.length > 1 && <Lines title="Attendance rate by session" min={0} max={100} format={n => `${Math.round(n)}%`} labels={weeks.map(w => fmtShort(ymd(new Date(w.meeting.starts_at))))} series={[{ name: 'Attendance rate', values: weeks.map(w => (w.rate === null ? null : w.rate * 100)) }]} />}
      <DataTable caption="Attendance by student" rows={rows} start={[5, -1]} columns={[{ label: 'Student', sort: r => r.name, cell: r => r.name }, { label: 'Present', num: true, sort: r => r.present, cell: r => r.present }, { label: 'Late', num: true, sort: r => r.late, cell: r => r.late }, { label: 'Excused', num: true, sort: r => r.excused, cell: r => r.excused }, { label: 'Absent', num: true, sort: r => r.absent, cell: r => r.absent }, { label: 'Rate', num: true, sort: r => r.rate ?? -1, cell: r => <>{pct(r.rate)}{r.rate !== null && r.rate < team.attendance_goal && <> <Badge tone="warn">Below goal</Badge></>}</> }, { label: 'Tournaments', num: true, sort: r => r.trips, cell: r => r.trips }]} />
    </>
  );
}
