import { useMemo, useState } from 'react';
import { Badge, ConfirmButton, FormButton, Modal, Page, Panel, type Field } from '../components/ui';
import { saveFile } from '../lib/download';
import { googleLink, toIcs, type CalItem } from '../lib/ics';
import { href } from '../lib/router';
import { useStore } from '../lib/store';
import type { Meeting } from '../lib/types';
import { addDays, fmtDay, fmtTime, parseDay, sentence, ymd } from '../lib/util';

type Kind = 'tournament' | 'practice' | 'meeting' | 'fundraiser' | 'deadline';
interface Item extends CalItem { kind: Kind; link?: string; meeting?: Meeting }
const KINDS: Record<Kind, string> = { tournament: 'Tournaments', practice: 'Practices', meeting: 'Meetings', fundraiser: 'Fundraisers', deadline: 'Deadlines' };
const local = (iso: string) => { const d = new Date(iso); return `${ymd(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

export default function Calendar() {
  const s = useStore();
  const { data, can, team } = s;
  const [view, setView] = useState<'month' | 'week'>('month');
  const [at, setAt] = useState(() => new Date());
  const [hidden, setHidden] = useState<Kind[]>([]);
  const [open, setOpen] = useState<Item | null>(null);
  const manage = can('meetings.manage');
  const items = useMemo<Item[]>(() => [
    ...data.tournaments.map(t => ({ id: t.id, kind: 'tournament' as const, title: t.name, start: t.start_date, end: t.end_date, allDay: true, location: t.location, notes: t.notes, link: href('tournaments', t.id) })),
    ...data.tournaments.filter(t => t.status !== 'completed').map(t => ({ id: `${t.id}-deadline`, kind: 'deadline' as const, title: `Sign up by today: ${t.name}`, start: t.registration_deadline, end: t.registration_deadline, allDay: true, link: href('tournaments', t.id) })),
    ...data.prep_items.map(p => ({ id: p.id, kind: 'deadline' as const, title: `Due: ${p.title}`, start: p.due_on, end: p.due_on, allDay: true, notes: p.detail, link: href('practice') })),
    ...data.meetings.map(m => ({ id: m.id, kind: (m.kind === 'practice' || m.kind === 'fundraiser' ? m.kind : 'meeting') as Kind, title: m.title, start: m.starts_at, end: m.ends_at, allDay: false, location: m.location, notes: m.agenda, meeting: m })),
  ], [data]);
  const shown = items.filter(i => !hidden.includes(i.kind));
  const on = (d: string) => shown.filter(i => (i.allDay ? i.start <= d && i.end >= d : ymd(new Date(i.start)) === d)).sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start));
  const first = view === 'month' ? new Date(at.getFullYear(), at.getMonth(), 1) : at;
  const begin = addDays(first, -first.getDay());
  const count = view === 'week' ? 7 : Math.ceil((first.getDay() + new Date(at.getFullYear(), at.getMonth() + 1, 0).getDate()) / 7) * 7;
  const days = Array.from({ length: count }, (_, i) => ymd(addDays(begin, i)));
  const move = (n: number) => setAt(view === 'month' ? new Date(at.getFullYear(), at.getMonth() + n, 1) : addDays(at, 7 * n));
  const title = view === 'month' ? at.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : `Week of ${fmtDay(days[0], true)}`;
  const today = ymd();
  const fields: Field[] = [{ name: 'title', label: 'Title', required: true }, { name: 'kind', label: 'Type', type: 'select', options: [['meeting', 'Team meeting'], ['practice', 'Practice'], ['officer', 'Officer meeting'], ['fundraiser', 'Fundraiser'], ['other', 'Other']] }, { name: 'audience', label: 'Who sees it', type: 'select', options: [['team', 'Whole team'], ['officers', 'Officers only']] }, { name: 'starts', label: 'Starts', type: 'datetime-local', required: true }, { name: 'ends', label: 'Ends', type: 'datetime-local', required: true }, { name: 'location', label: 'Location' }, { name: 'agenda', label: 'Plan or agenda, one item per line', type: 'textarea' }];
  const repeat: Field = { name: 'repeat', label: 'Repeat weekly for how many weeks?', type: 'number', min: 1, max: 40, step: 1, help: 'Use 1 for a single event.' };
  const row = (v: Record<string, string>, week = 0) => ({ title: v.title, kind: v.kind as Meeting['kind'], audience: v.audience as Meeting['audience'], location: v.location, agenda: v.agenda, starts_at: addDays(new Date(v.starts), week * 7).toISOString(), ends_at: addDays(new Date(v.ends), week * 7).toISOString() });
  const check = (v: Record<string, string>) => (v.ends <= v.starts ? 'It has to end after it starts.' : null);
  const current = open?.meeting ? data.meetings.find(m => m.id === open.meeting!.id) : undefined;
  return (
    <Page title="Calendar" intro="Tournaments, practices, meetings, fundraisers and deadlines in one place."
      actions={<><button onClick={async () => { try { await saveFile(`${team.slug}-calendar.ics`, toIcs(team.name, shown.filter(i => i.end.slice(0, 10) >= today)), 'text/calendar'); s.toast('Calendar file saved. Open it to add the events to your calendar.'); } catch { s.toast('The download didn’t go through.', true); } }}>Export calendar file</button>
        {manage && <FormButton label="Add event" className="primary" fields={[...fields, repeat]} initial={{ starts: `${today}T15:15`, ends: `${today}T16:45`, repeat: 1 }} validate={check} onSave={v => s.insertMany('meetings', Array.from({ length: v.repeat || 1 }, (_, i) => ({ ...row(v, i), minutes: '', minutes_approved: false })), v.repeat > 1 ? `${v.repeat} events added` : 'Event added')} />}</>}>
      <Panel>
        <div className="row spread"><div className="row"><button aria-label="Previous" onClick={() => move(-1)}>←</button><button onClick={() => setAt(new Date())}>Today</button><button aria-label="Next" onClick={() => move(1)}>→</button><h2 aria-live="polite">{title}</h2></div>
          <div className="segmented" role="group" aria-label="View"><button aria-pressed={view === 'month'} onClick={() => setView('month')}>Month</button><button aria-pressed={view === 'week'} onClick={() => setView('week')}>Week</button></div></div>
        <div className="row keys" role="group" aria-label="Show or hide">{(Object.keys(KINDS) as Kind[]).map(k => <label key={k} className="check"><input type="checkbox" checked={!hidden.includes(k)} onChange={() => setHidden(h => (h.includes(k) ? h.filter(x => x !== k) : [...h, k]))} /><i className={`dot ${k}`} />{KINDS[k]}</label>)}</div>
        <div className={`calendar ${view}`}>
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => <div key={d} className="dow" aria-hidden="true">{d}</div>)}
          {days.map(d => { const list = on(d); const out = view === 'month' && parseDay(d).getMonth() !== at.getMonth(); return (
            <section key={d} className={`${out ? 'out ' : ''}${d === today ? 'today ' : ''}${list.length ? '' : 'none'}`} aria-label={fmtDay(d)}><span className="date"><b>{parseDay(d).getDate()}</b><em>{fmtDay(d)}</em></span>
              {list.map(i => <button key={i.id} className={`item ${i.kind}`} onClick={() => setOpen(i)}>{!i.allDay && <small>{fmtTime(i.start)}</small>}{i.title}</button>)}</section>); })}
        </div>
      </Panel>
      {open && <Modal title={open.title} onClose={() => setOpen(null)}>
        <p><Badge>{KINDS[open.kind].replace(/s$/, '')}</Badge> {open.meeting?.audience === 'officers' && <Badge>Officers only</Badge>}</p>
        <p>{open.allDay ? (open.start === open.end ? fmtDay(open.start, true) : `${fmtDay(open.start)} to ${fmtDay(open.end, true)}`) : `${fmtDay(ymd(new Date(open.start)), true)}, ${fmtTime(open.start)} to ${fmtTime(open.end)}`}{open.location && <><br />{open.location}</>}</p>
        {open.notes && <p className="pre">{open.notes}</p>}
        <div className="row"><a className="button" href={googleLink(open)} target="_blank" rel="noopener noreferrer">Add to Google Calendar</a>{open.link && <a className="button" href={open.link} onClick={() => setOpen(null)}>Open page</a>}
          {manage && current && <><FormButton label="Edit" title={`Edit ${sentence(current.kind)}`} fields={fields} initial={{ ...current, starts: local(current.starts_at), ends: local(current.ends_at) }} validate={check} onSave={async v => { const ok = await s.update('meetings', current, row(v), 'Event updated'); if (ok) setOpen(null); return ok; }} /><ConfirmButton label="Delete" yes="Delete event" question={`Delete ${current.title} on ${fmtDay(ymd(new Date(current.starts_at)))}? Its attendance goes too.`} onYes={async () => { const ok = await s.remove('meetings', current, 'Event deleted'); if (ok) setOpen(null); return ok; }} /></>}</div>
      </Modal>}
    </Page>
  );
}
