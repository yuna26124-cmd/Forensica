import { useState } from 'react';
import { Badge, ConfirmButton, Empty, FormButton, Page, Panel, Tabs, type Field, type Tone } from '../components/ui';
import { useStore } from '../lib/store';
import type { Doc, Succession, Task } from '../lib/types';
import { fmtDay, fmtShort, fmtTime, sentence, ymd } from '../lib/util';

export default function Officers() {
  return (
    <Page title="Officer desk" intro="Who owns what, what’s due, and what the next officers need to know.">
      <Panel><Tabs label="Officer desk" tabs={[{ id: 'tasks', label: 'Task board', body: () => <Board /> }, { id: 'jobs', label: 'Positions', body: () => <Jobs /> }, { id: 'minutes', label: 'Agendas and minutes', body: () => <Minutes /> }, { id: 'docs', label: 'Documents', body: () => <Docs /> }, { id: 'handoff', label: 'Succession', body: () => <Handoff /> }]} /></Panel>
    </Page>
  );
}

function Board() {
  const s = useStore();
  const { data, me } = s;
  const [who, setWho] = useState('');
  const people: [string, string][] = data.members.filter(m => m.status !== 'alumni').sort((a, b) => Number(a.role === 'member') - Number(b.role === 'member') || a.name.localeCompare(b.name)).map(m => [m.id, m.name]);
  const fields: Field[] = [{ name: 'title', label: 'Task', required: true }, { name: 'detail', label: 'Details', type: 'textarea', rows: 3 }, { name: 'assignee_id', label: 'Owner', type: 'select', options: [['', 'No one yet'], ...people] }, { name: 'due_on', label: 'Due', type: 'date' }, { name: 'area', label: 'Area', type: 'select', options: ['Tournaments', 'Practice', 'Finances', 'Fundraising', 'Communications', 'Recruiting', 'Governance', 'Handoff', 'Other'].map(a => [a, a]) }, { name: 'priority', label: 'Priority', type: 'select', options: [['normal', 'Normal'], ['high', 'High']] }];
  const clean = (v: Record<string, any>) => ({ title: v.title, detail: v.detail, assignee_id: v.assignee_id || null, due_on: v.due_on || null, area: v.area, priority: v.priority }); // eslint-disable-line
  const tasks = data.tasks.filter(t => !who || (who === 'none' ? !t.assignee_id : t.assignee_id === who)).sort((a, b) => (a.due_on ?? '9').localeCompare(b.due_on ?? '9'));
  const open = data.tasks.filter(t => t.status !== 'done' && t.assignee_id);
  const load = [...new Set(open.map(t => t.assignee_id!))].map(id => ({ id, n: open.filter(t => t.assignee_id === id).length })).sort((a, b) => b.n - a.n);
  const heavy = load[0] && load[0].n >= 4 && load[0].n > open.length / 3 ? load[0] : null;
  const columns: [Task['status'], string][] = [['todo', 'To do'], ['doing', 'Doing'], ['done', 'Done']];
  return (
    <>
      <div className="row spread"><label className="inline">Show<select id="task-owner" value={who} onChange={e => setWho(e.target.value)}><option value="">Everyone</option><option value={me.id}>My tasks</option><option value="none">No owner</option>{load.filter(l => l.id !== me.id).map(l => <option key={l.id} value={l.id}>{s.nameOf(l.id)} ({l.n})</option>)}</select></label>
        <FormButton label="Add task" className="primary" fields={fields} initial={{ area: 'Tournaments' }} onSave={v => s.insert('tasks', { ...clean(v), status: 'todo', created_at: new Date().toISOString() } as never, 'Task added')} /></div>
      {heavy && <p className="note">{s.nameOf(heavy.id)} has {heavy.n} of {open.length} open tasks. Consider sharing some.</p>}
      <div className="board">{columns.map(([st, name], ci) => { const list = tasks.filter(t => t.status === st); return (
        <section key={st} aria-label={name}><h3>{name} <span>{list.length}</span></h3>
          {list.map(t => <article key={t.id}><h4>{t.title}</h4>{t.detail && <p>{t.detail}</p>}
            <div className="meta">{s.nameOf(t.assignee_id)}{t.due_on && `, due ${fmtShort(t.due_on)}`} <Badge>{t.area}</Badge> {t.status !== 'done' && t.due_on && t.due_on < ymd() ? <Badge tone="bad">Overdue</Badge> : t.priority === 'high' && t.status !== 'done' && <Badge tone="warn">High</Badge>}</div>
            <div className="row tight">{ci > 0 && <button className="quiet" aria-label={`Move ${t.title} to ${columns[ci - 1][1]}`} onClick={() => s.update('tasks', t, { status: columns[ci - 1][0] })}>← {columns[ci - 1][1]}</button>}{ci < 2 && <button className="quiet" aria-label={`Move ${t.title} to ${columns[ci + 1][1]}`} onClick={() => s.update('tasks', t, { status: columns[ci + 1][0] })}>{columns[ci + 1][1]} →</button>}
              <FormButton label="Edit" aria={`Edit ${t.title}`} className="quiet" fields={fields} initial={{ ...t, assignee_id: t.assignee_id ?? '' }} onSave={v => s.update('tasks', t, clean(v) as never, 'Task updated')} />{st === 'done' && <button className="quiet danger" aria-label={`Delete ${t.title}`} onClick={() => s.remove('tasks', t, 'Task deleted')}>Delete</button>}</div></article>)}
          {!list.length && <Empty>Nothing here.</Empty>}</section>); })}</div>
    </>
  );
}

function Jobs() {
  const s = useStore();
  const { data, can } = s;
  const edit = can('roles.assign');
  const fields: Field[] = [{ name: 'title', label: 'Position', required: true }, { name: 'holder_id', label: 'Held by', type: 'select', options: [['', 'Vacant'], ...data.members.filter(m => m.role !== 'advisor').map(m => [m.id, m.name] as [string, string])] }, { name: 'duties', label: 'Responsibilities, one per line', type: 'textarea', rows: 5 }];
  const clean = (v: Record<string, string>) => ({ title: v.title, holder_id: v.holder_id || null, duties: v.duties.split('\n').map(x => x.trim()).filter(Boolean) });
  return (
    <>
      <div className="row spread"><p className="muted">Add as many positions as your team uses. A position is a job title. What someone can see is set by their access role on the Members page.</p>{edit && <FormButton label="Add position" fields={fields} onSave={v => s.insert('positions', { ...clean(v), sort: data.positions.length + 1 }, 'Position added')} />}</div>
      <div className="cards">{[...data.positions].sort((a, b) => a.sort - b.sort).map(p => <article key={p.id} className="card"><h3>{p.title}</h3><p>{p.holder_id ? s.nameOf(p.holder_id) : <Badge tone="warn">Vacant</Badge>}</p><ul>{p.duties.map(d => <li key={d}>{d}</li>)}</ul>{edit && <div className="row tight"><FormButton label="Edit" aria={`Edit ${p.title}`} className="quiet" fields={fields} initial={{ ...p, holder_id: p.holder_id ?? '', duties: p.duties.join('\n') }} onSave={v => s.update('positions', p, clean(v), 'Position updated')} /><ConfirmButton label="Delete" aria={`Delete ${p.title}`} yes="Delete position" question={`Delete the ${p.title} position and its succession plan?`} onYes={() => s.remove('positions', p, 'Position deleted')} /></div>}</article>)}</div>
    </>
  );
}

function Minutes() {
  const s = useStore();
  const { data, can } = s;
  const now = new Date().toISOString();
  const list = [...data.meetings].filter(m => m.kind === 'officer' || m.kind === 'meeting');
  const next = list.filter(m => m.ends_at >= now).sort((a, b) => a.starts_at.localeCompare(b.starts_at)).slice(0, 3);
  const past = list.filter(m => m.ends_at < now).sort((a, b) => b.starts_at.localeCompare(a.starts_at)).slice(0, 12);
  const [id, setId] = useState(next.find(m => m.kind === 'officer')?.id ?? next[0]?.id ?? past[0]?.id ?? '');
  const m = data.meetings.find(x => x.id === id);
  const option = (x: typeof list[number]) => <option key={x.id} value={x.id}>{x.title}, {fmtDay(ymd(new Date(x.starts_at)))}</option>;
  return (
    <>
      <label className="inline">Meeting<select id="minutes-meeting" value={id} onChange={e => setId(e.target.value)}><optgroup label="Coming up">{next.map(option)}</optgroup><optgroup label="Past">{past.map(option)}</optgroup></select></label>
      {m && <div className="grid two">
        <section><h3>Agenda</h3><ol className="agenda">{m.agenda.split('\n').filter(Boolean).map((l, i) => <li key={i}>{l}</li>)}</ol>{!m.agenda && <Empty>No agenda yet.</Empty>}{can('meetings.manage') && <FormButton label="Edit agenda" fields={[{ name: 'agenda', label: 'One item per line', type: 'textarea', rows: 8 }]} initial={m} onSave={v => s.update('meetings', m, { agenda: v.agenda }, 'Agenda saved')} />}</section>
        <section><h3>Minutes {m.minutes && <Badge tone={m.minutes_approved ? 'good' : 'warn'}>{m.minutes_approved ? 'Approved' : 'Draft'}</Badge>}</h3>{m.minutes ? <p className="pre">{m.minutes}</p> : <Empty>{m.starts_at > now ? `This meeting starts ${fmtDay(ymd(new Date(m.starts_at)))} at ${fmtTime(m.starts_at)}.` : 'No minutes yet.'}</Empty>}
          {can('meetings.manage') && <div className="row"><FormButton label="Write minutes" fields={[{ name: 'minutes', label: 'What was decided, and who’s doing what', type: 'textarea', rows: 10 }]} initial={m} onSave={v => s.update('meetings', m, { minutes: v.minutes, minutes_approved: false }, 'Minutes saved')} />{m.minutes && !m.minutes_approved && <button onClick={() => s.update('meetings', m, { minutes_approved: true }, 'Minutes approved')}>Mark approved</button>}</div>}</section>
      </div>}
    </>
  );
}

function Docs() {
  const s = useStore();
  const { data, can } = s;
  const full = can('documents.manage');
  const kinds: [string, string][] = full ? [['constitution', 'Constitution'], ['policy', 'Policy'], ['transition', 'Handoff notes'], ['other', 'Other']] : [['transition', 'Handoff notes']];
  const fields: Field[] = [{ name: 'title', label: 'Title', required: true }, { name: 'kind', label: 'Type', type: 'select', options: kinds }, { name: 'version', label: 'Version', required: true, maxLength: 20 }, { name: 'status', label: 'Status', type: 'select', options: [['draft', 'Draft'], ['adopted', 'Adopted'], ['archived', 'Archived']] }, { name: 'audience', label: 'Who sees it', type: 'select', options: [['officers', 'Officers only'], ['team', 'Whole team']] }, { name: 'body', label: 'Text', type: 'textarea', rows: 14, required: true }];
  const clean = (v: Record<string, string>) => ({ title: v.title, kind: v.kind, version: v.version, status: v.status, audience: v.audience, body: v.body, updated_on: ymd() }) as Omit<Doc, 'id' | 'team_id'>;
  const tone: Record<Doc['status'], Tone> = { adopted: 'good', draft: 'warn', archived: 'plain' };
  return (
    <>
      <div className="row spread"><p className="muted">To change an adopted document, add a new version and archive the old one, so the history stays.</p><FormButton label="Add document" className="primary" wide fields={fields} initial={{ version: '1.0' }} onSave={v => s.insert('documents', clean(v), 'Document saved')} /></div>
      {(['constitution', 'policy', 'transition', 'other'] as const).map(k => { const list = data.documents.filter(d => d.kind === k).sort((a, b) => b.updated_on.localeCompare(a.updated_on)); return list.length > 0 && <section key={k}><h3>{{ constitution: 'Constitution', policy: 'Policies', transition: 'Handoff notes', other: 'Other' }[k]}</h3>{list.map(d => <details key={d.id} className="doc"><summary><strong>{d.title}</strong> <Badge tone={tone[d.status]}>{sentence(d.status)}</Badge> <span className="muted">Version {d.version}, {fmtShort(d.updated_on)}</span></summary><p className="pre">{d.body}</p>{(full || d.kind === 'transition') && <div className="row"><FormButton label="Edit" aria={`Edit ${d.title}`} wide fields={fields} initial={d} onSave={v => s.update('documents', d, clean(v), 'Document updated')} />{full && <ConfirmButton label="Delete" aria={`Delete ${d.title}`} yes="Delete document" question={`Delete ${d.title}? Archiving keeps the history.`} onYes={() => s.remove('documents', d, 'Document deleted')} />}</div>}</details>)}</section>; })}
    </>
  );
}

const STAGE: Record<Succession['stage'], [string, Tone]> = { none: ['Not started', 'bad'], shadowing: ['Shadowing', 'warn'], ready: ['Ready', 'good'], handed_off: ['Handed off', 'good'] };
function Handoff() {
  const s = useStore();
  const { data, can } = s;
  const edit = can('roles.assign');
  const rows = [...data.positions].sort((a, b) => a.sort - b.sort).map(p => ({ p, plan: data.succession.find(x => x.position_id === p.id) }));
  const covered = rows.filter(r => r.plan && r.plan.stage !== 'none').length;
  return (
    <>
      <p><strong>{covered} of {rows.length} positions</strong> have someone learning the job. Aim for every position by spring, so nothing depends on one person.</p>
      <div className="cards">{rows.map(({ p, plan }) => <article key={p.id} className="card"><h3>{p.title}</h3><p>Now: {p.holder_id ? s.nameOf(p.holder_id) : 'Vacant'}<br />Next: {plan?.candidate_id ? s.nameOf(plan.candidate_id) : 'No one yet'}</p><Badge tone={STAGE[plan?.stage ?? 'none'][1]}>{STAGE[plan?.stage ?? 'none'][0]}</Badge>{plan?.notes && <p>{plan.notes}</p>}
        {!data.documents.some(d => d.kind === 'transition' && d.title.toLowerCase().includes(p.title.toLowerCase())) && <p className="muted">No handoff notes yet. Add a document titled “{p.title} handoff notes”.</p>}
        {edit && <FormButton label="Update plan" aria={`Update plan for ${p.title}`} className="quiet" fields={[{ name: 'candidate_id', label: 'Who’s learning the job', type: 'select', options: [['', 'No one yet'], ...data.members.filter(m => m.role !== 'advisor' && m.status === 'active' && m.id !== p.holder_id).map(m => [m.id, m.name] as [string, string])] }, { name: 'stage', label: 'Stage', type: 'select', options: Object.entries(STAGE).map(([k, [l]]) => [k, l]) }, { name: 'notes', label: 'What they’ve done, and what’s next', type: 'textarea', rows: 3 }]} initial={{ stage: plan?.stage ?? 'none', candidate_id: plan?.candidate_id ?? '', notes: plan?.notes ?? '' }} onSave={v => { const row = { position_id: p.id, candidate_id: v.candidate_id || null, stage: v.stage, notes: v.notes }; return plan ? s.update('succession', plan, row, 'Plan updated') : s.insert('succession', row, 'Plan saved'); }} />}</article>)}</div>
    </>
  );
}
