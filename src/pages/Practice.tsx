import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge, ConfirmButton, DataTable, Empty, FormButton, Page, Panel, Tabs, type Field } from '../components/ui';
import { TOPICS } from '../data/topics';
import { href } from '../lib/router';
import { pairMockRound, suggestPairs } from '../lib/stats';
import { useStore } from '../lib/store';
import type { Mock, TeamEvent } from '../lib/types';
import { clock, fmtDay, fmtShort, fmtTime, newId, plural, relative, sentence, shuffle, ymd } from '../lib/util';

export default function Practice() {
  return (
    <Page title="Practice" intro="Plan sessions, time speeches, draw topics and run mock tournaments.">
      <Panel><Tabs label="Practice tools" tabs={[{ id: 'plan', label: 'Schedule and prep', body: () => <Plan /> }, { id: 'timer', label: 'Speech timer', body: () => <Timer /> }, { id: 'topics', label: 'Impromptu topics', body: () => <Topics /> }, { id: 'partners', label: 'Partners', body: () => <Partners /> }, { id: 'mocks', label: 'Mock tournaments', body: () => <Mocks /> }, { id: 'library', label: 'Resource library', body: () => <Library /> }]} /></Panel>
    </Page>
  );
}

function Plan() {
  const s = useStore();
  const { data, me, can } = s;
  const manage = can('training.manage');
  const next = data.meetings.filter(m => m.kind === 'practice' && new Date(m.ends_at) > new Date()).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const items = [...data.prep_items].sort((a, b) => a.due_on.localeCompare(b.due_on));
  const mine = items.filter(i => i.due_on >= ymd(new Date(Date.now() - 14 * 86_400_000)));
  const fields: Field[] = [{ name: 'title', label: 'What to prepare', required: true }, { name: 'detail', label: 'Details', type: 'textarea', rows: 3 }, { name: 'event_id', label: 'Event', type: 'select', options: [['', 'Everyone'], ...data.events.filter(e => e.active).map(e => [e.id, e.name] as [string, string])] }, { name: 'tournament_id', label: 'For', type: 'select', options: [['', 'General practice'], ...data.tournaments.filter(t => t.status !== 'completed').map(t => [t.id, t.name] as [string, string])] }, { name: 'due_on', label: 'Due', type: 'date', required: true }];
  const clean = (v: Record<string, string>) => ({ title: v.title, detail: v.detail, event_id: v.event_id || null, tournament_id: v.tournament_id || null, due_on: v.due_on });
  return (
    <div className="grid two">
      <section><h3>Next practices</h3>{next.length ? next.slice(0, 3).map((m, i) => <details key={m.id} className="doc" open={i === 0}><summary><strong>{m.title.replace('Practice: ', '')}</strong> <span className="muted">{fmtDay(ymd(new Date(m.starts_at)))}, {fmtTime(m.starts_at)}, {m.location}</span></summary><ol className="agenda">{m.agenda.split('\n').filter(Boolean).map((l, j) => <li key={j}>{l}</li>)}</ol></details>) : <Empty>No practices scheduled.</Empty>}<p><a href={href('calendar')}>Add or change practices on the calendar</a></p></section>
      <section><div className="panel-head"><h3>Preparation deadlines</h3>{manage && <FormButton label="Add deadline" fields={fields} onSave={v => s.insert('prep_items', clean(v), 'Deadline added')} />}</div>
        {mine.length ? <ul className="list">{mine.map(p => { const done = data.prep_done.find(d => d.prep_item_id === p.id && d.member_id === me.id); return <li key={p.id}><label className="check grow"><input type="checkbox" checked={!!done} disabled={s.busy} onChange={() => (done ? s.remove('prep_done', done) : s.insert('prep_done', { prep_item_id: p.id, member_id: me.id }, 'Nice work'))} /><span><strong>{p.title}</strong><small>{p.detail} {p.event_id && `${s.eventName(p.event_id)}, `}due {relative(p.due_on)}{manage && `, ${plural(data.prep_done.filter(d => d.prep_item_id === p.id).length, 'person', 'people')} finished`}</small></span></label>{manage && <button className="quiet danger" aria-label={`Delete ${p.title}`} onClick={() => s.remove('prep_items', p, 'Deadline removed')}>Delete</button>}</li>; })}</ul> : <Empty>Nothing due right now.</Empty>}</section>
    </div>
  );
}

/* ---------- Timer ---------- */

let audio: AudioContext | null = null;
function beep(times: number) {
  try {
    audio ??= new AudioContext(); void audio.resume();
    for (let i = 0; i < times; i++) { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 880; g.gain.value = 0.15; o.connect(g).connect(audio.destination); o.start(audio.currentTime + i * 0.25); o.stop(audio.currentTime + i * 0.25 + 0.15); }
  } catch { /* no sound available: the screen still shows the signals */ }
}

/** Counts from a saved end time instead of adding up ticks, so it stays right when the tab sleeps. */
function useCountdown(total: number) {
  const [left, setLeft] = useState(total);
  const [end, setEnd] = useState<number | null>(null);
  useEffect(() => { if (end === null) return; const t = setInterval(() => setLeft((end - Date.now()) / 1000), 100); return () => clearInterval(t); }, [end]);
  return { left, running: end !== null, start: () => setEnd(Date.now() + left * 1000), pause: () => { if (end !== null) setLeft((end - Date.now()) / 1000); setEnd(null); }, reset: (n = total) => { setEnd(null); setLeft(n); } };
}

function Timer() {
  const { data, me } = useStore();
  const events = data.events.filter(e => e.active && e.segments.length).sort((a, b) => a.sort - b.sort);
  const [id, setId] = useState(events.find(e => me.event_ids.includes(e.id))?.id ?? events[0]?.id);
  const event = events.find(e => e.id === id) ?? events[0];
  if (!event) return <Empty>Add an event with a time limit in Team setup first.</Empty>;
  return <><label className="inline">Event<select id="timer-event" value={event.id} onChange={e => setId(e.target.value)}>{events.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label><Clock key={event.id} event={event} /></>;
}

function Clock({ event }: { event: TeamEvent }) {
  const [at, setAt] = useState(0);
  const [sound, setSound] = useState(true);
  const segment = event.segments[at];
  const main = useCountdown(segment.seconds);
  const sides = event.category === 'debate' && event.prep_seconds > 0;
  const beeped = useRef(new Set<number>());
  useEffect(() => {
    if (!main.running || !sound) return;
    for (const [mark, times] of [[60, 1], [30, 1], [0, 2], [-event.grace_seconds, 3]] as const) if (main.left <= mark && main.left > mark - 1 && !beeped.current.has(mark) && segment.seconds > mark) { beeped.current.add(mark); beep(times); }
  }, [main.left, main.running, sound, event.grace_seconds, segment.seconds]);
  const pick = (i: number) => { setAt(i); main.reset(event.segments[i].seconds); beeped.current.clear(); };
  const over = main.left < 0, grace = over && main.left >= -event.grace_seconds;
  const message = !over ? (main.left <= 30 ? 'Finish your last sentence' : main.left <= 60 ? 'One minute left' : main.running ? 'Speaking' : 'Ready') : grace ? 'Time. You’re in the grace period' : 'Over time';
  return (
    <div className="timer-grid">
      <div className={`timer ${over && !grace ? 'over' : main.left <= 60 ? 'soon' : ''}`}>
        <p>{segment.label}</p><div className="time" role="timer">{clock(main.left)}</div><p role="status">{message}</p>
        <div className="row center"><button className="light" onClick={main.running ? main.pause : main.start}>{main.running ? 'Pause' : 'Start'}</button><button className="ghost" onClick={() => { main.reset(); beeped.current.clear(); }}>Reset</button>{at < event.segments.length - 1 && <button className="ghost" onClick={() => pick(at + 1)}>Next speech</button>}</div>
      </div>
      <div>
        {event.segments.length > 1 && <><h3>Order of speeches</h3><ol className="segments">{event.segments.map((g, i) => <li key={i}><button aria-current={i === at} onClick={() => pick(i)}><span>{g.label}</span><span>{clock(g.seconds)}</span></button></li>)}</ol></>}
        {event.prep_seconds > 0 && <><h3>Prep time</h3>{sides ? <><Prep label="Side A" total={event.prep_seconds} /><Prep label="Side B" total={event.prep_seconds} /></> : <Prep label="Preparation" total={event.prep_seconds} />}</>}
        <label className="check"><input id="timer-sound" type="checkbox" checked={sound} onChange={e => setSound(e.target.checked)} />Beep at 1:00, 0:30 and time</label>
        <p className="muted">{event.grace_seconds > 0 ? `This event has a ${event.grace_seconds}-second grace period.` : 'This event has no grace period.'} Always follow the tournament’s own rules.</p>
      </div>
    </div>
  );
}
function Prep({ label, total }: { label: string; total: number }) {
  const t = useCountdown(total);
  return <div className="prep"><span>{label}</span><strong role="timer">{clock(Math.max(0, t.left))}</strong><button aria-label={`${t.running ? 'Pause' : 'Start'} prep, ${label}`} disabled={t.left <= 0} onClick={t.running && t.left > 0 ? t.pause : t.start}>{t.running && t.left > 0 ? 'Pause' : 'Start'}</button><button className="quiet" aria-label={`Reset prep, ${label}`} onClick={() => t.reset()}>Reset</button></div>;
}

function Topics() {
  const [set, setSet] = useState('');
  const pool = useMemo(() => (set ? TOPICS[set] : Object.values(TOPICS).flat()), [set]);
  const [drawn, setDrawn] = useState<string[]>(() => shuffle(Object.values(TOPICS).flat()).slice(0, 3));
  const [chosen, setChosen] = useState('');
  const t = useCountdown(7 * 60);
  const draw = () => { setDrawn(shuffle(pool.filter(x => !drawn.includes(x))).slice(0, 3)); setChosen(''); t.reset(); };
  return (
    <>
      <div className="row spread"><label className="inline">Topic type<select id="topic-type" value={set} onChange={e => setSet(e.target.value)}><option value="">Any</option>{Object.keys(TOPICS).map(k => <option key={k}>{k}</option>)}</select></label><button className="primary" onClick={draw}>Draw three topics</button></div>
      <div className="slips">{drawn.map(d => <button key={d} aria-pressed={chosen === d} onClick={() => { setChosen(d); t.reset(); }}>{d}</button>)}</div>
      {chosen ? <div className={`timer ${t.left < 0 ? 'over' : t.left <= 60 ? 'soon' : ''}`}><p>{chosen}</p><div className="time" role="timer">{clock(t.left)}</div><p role="status">{t.left < 0 ? 'Time' : t.left > 5 * 60 ? 'Plan: a hook, two points, one example each' : 'Speak'}</p><div className="row center"><button className="light" onClick={t.running ? t.pause : t.start}>{t.running ? 'Pause' : 'Start 7 minutes'}</button><button className="ghost" onClick={() => t.reset()}>Reset</button></div></div>
        : <Empty>Pick one topic. You get 7 minutes in total to prepare and speak. Most people plan for about two.</Empty>}
    </>
  );
}

function Partners() {
  const s = useStore();
  const { data, can, me } = s;
  const manage = can('training.manage');
  const [eventId, setEventId] = useState(data.events.find(e => me.event_ids.includes(e.id))?.id ?? data.events[0]?.id ?? '');
  const plan = suggestPairs(data, eventId, data.members);
  const past = [...data.practice_pairs].sort((a, b) => b.practice_on.localeCompare(a.practice_on));
  return (
    <div className="grid two">
      <section><h3>Suggested pairs</h3><label className="inline">Event<select id="pair-event" value={eventId} onChange={e => setEventId(e.target.value)}>{data.events.filter(e => e.active).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
        {plan.pairs.length ? <ul className="list">{plan.pairs.map(p => <li key={p.a.id + p.b.id}><div><strong>{p.a.name} and {p.b.name}</strong><span>{p.gap === 0 ? 'Same experience level' : p.gap === 1 ? 'One is a step ahead and can mentor' : 'Big experience gap, so start slowly'}{p.before ? `, practiced together ${plural(p.before, 'time')}` : ', new pairing'}</span></div>{manage && <button className="quiet" aria-label={`Use this pair: ${p.a.name} and ${p.b.name}`} onClick={() => s.insert('practice_pairs', { member_id: p.a.id, partner_id: p.b.id, event_id: eventId, focus: '', practice_on: ymd() }, 'Pair saved')}>Use this pair</button>}</li>)}</ul> : <Empty>At least two active members need to list this event.</Empty>}
        {plan.left.length > 0 && <p className="muted">No match yet: {plan.left.map(m => m.name).join(', ')}.</p>}</section>
      <section><h3>Recent pairs</h3><DataTable caption="Practice pairs" rows={past} empty="No pairs yet." columns={[{ label: 'Pair', cell: p => `${s.nameOf(p.member_id)} and ${s.nameOf(p.partner_id)}` }, { label: 'Event', cell: p => data.events.find(e => e.id === p.event_id)?.abbr }, { label: 'Date', cell: p => fmtShort(p.practice_on) }, { label: 'Focus', cell: p => (manage ? <FormButton label={p.focus || 'Add focus'} className="quiet" title="Practice focus" fields={[{ name: 'focus', label: 'What to work on' }]} initial={p} onSave={v => s.update('practice_pairs', p, { focus: v.focus }, 'Saved')} /> : p.focus) }]} /></section>
    </div>
  );
}

function Mocks() {
  const s = useStore();
  const { data, can } = s;
  const manage = can('training.manage');
  const list = [...data.mocks].sort((a, b) => b.held_on.localeCompare(a.held_on));
  const people: [string, string][] = data.members.filter(m => m.role !== 'advisor' && m.status !== 'inactive' && m.status !== 'alumni').map(m => [m.id, m.name]);
  return (
    <>
      <div className="row spread"><p className="muted">Each round matches people with the same number of wins who haven’t met yet. A judge picks a winner.</p>{manage && <FormButton label="New mock tournament" className="primary" validate={v => (v.entrant_ids.length < 3 ? 'Choose at least three people.' : null)} fields={[{ name: 'name', label: 'Name', required: true }, { name: 'event_id', label: 'Event', type: 'select', options: data.events.filter(e => e.active).map(e => [e.id, e.name]) }, { name: 'held_on', label: 'Date', type: 'date', required: true }, { name: 'entrant_ids', label: 'Who’s in', type: 'checks', options: people }]} initial={{ held_on: ymd() }} onSave={v => s.insert('mocks', { name: v.name, event_id: v.event_id, held_on: v.held_on, entrant_ids: v.entrant_ids, status: 'planning' }, 'Mock tournament created')} />}</div>
      {list.length ? list.map(m => <MockView key={m.id} mock={m} manage={manage} />) : <Empty>No mock tournaments yet.</Empty>}
    </>
  );
}
function MockView({ mock, manage }: { mock: Mock; manage: boolean }) {
  const s = useStore();
  const rounds = s.data.mock_rounds.filter(r => r.mock_id === mock.id);
  const last = Math.max(0, ...rounds.map(r => r.round));
  const waiting = rounds.some(r => !r.winner_id);
  const known = mock.entrant_ids.filter(id => s.data.members.some(m => m.id === id));
  const table = known.map(id => ({ id, wins: rounds.filter(r => r.winner_id === id).length, losses: rounds.filter(r => r.winner_id && r.winner_id !== id && (r.a_id === id || r.b_id === id)).length })).sort((a, b) => b.wins - a.wins || a.losses - b.losses);
  const pair = () => s.run(async () => {
    await s.backend.insert('mock_rounds', pairMockRound(known, rounds).map(([a_id, b_id]) => ({ id: newId(), team_id: s.team.id, mock_id: mock.id, round: last + 1, a_id, b_id, judge: '', winner_id: b_id ? null : a_id })));
    if (mock.status === 'planning') await s.backend.update('mocks', mock, { status: 'running' });
  }, `Round ${last + 1} is ready`);
  return (
    <details className="doc" open={mock.status !== 'done'}><summary><strong>{mock.name}</strong> <Badge tone={mock.status === 'running' ? 'good' : 'plain'}>{sentence(mock.status)}</Badge> <span className="muted">{s.eventName(mock.event_id)}, {fmtDay(mock.held_on)}</span></summary>
      <div className="grid two"><section>{Array.from({ length: last }, (_, i) => last - i).map(n => <div key={n}><h4>Round {n}</h4><ul className="list">{rounds.filter(r => r.round === n).map(r => <li key={r.id}><div><strong>{s.nameOf(r.a_id)} {r.b_id ? `vs. ${s.nameOf(r.b_id)}` : 'has a bye'}</strong><span>{r.judge ? `Judge: ${r.judge}` : r.b_id ? 'No judge yet' : ''}{r.winner_id && r.b_id ? `. ${s.nameOf(r.winner_id)} won` : ''}</span></div>{manage && r.b_id && mock.status !== 'done' && <FormButton label={r.winner_id ? 'Change' : 'Record'} aria={`${r.winner_id ? 'Change' : 'Record'} result, ${s.nameOf(r.a_id)} vs. ${s.nameOf(r.b_id)}`} className="quiet" title="Round result" fields={[{ name: 'judge', label: 'Judge' }, { name: 'winner_id', label: 'Winner', type: 'select', options: [['', 'Not decided'], [r.a_id, s.nameOf(r.a_id)], [r.b_id, s.nameOf(r.b_id)]] }]} initial={{ judge: r.judge, winner_id: r.winner_id ?? '' }} onSave={v => s.update('mock_rounds', r, { judge: v.judge, winner_id: v.winner_id || null }, 'Saved')} />}</li>)}</ul></div>)}{!last && <Empty>No rounds yet.</Empty>}</section>
        <section><h4>Standings</h4><DataTable caption="Standings" rows={table} columns={[{ label: 'Student', cell: r => s.nameOf(r.id) }, { label: 'Wins', num: true, cell: r => r.wins }, { label: 'Losses', num: true, cell: r => r.losses }]} /></section></div>
      {manage && <div className="row">{mock.status !== 'done' && <button className="primary" disabled={waiting || s.busy} onClick={pair}>Pair round {last + 1}</button>}{waiting && <span className="muted">Record every result first.</span>}{mock.status === 'running' && !waiting && <button onClick={() => s.update('mocks', mock, { status: 'done' }, 'Mock tournament finished')}>Finish</button>}<ConfirmButton label="Delete" aria={`Delete ${mock.name}`} yes="Delete mock tournament" question={`Delete ${mock.name} and its rounds?`} onYes={() => s.remove('mocks', mock, 'Deleted')} /></div>}
    </details>
  );
}

function Library() {
  const s = useStore();
  const { data, can } = s;
  const [q, setQ] = useState(''), [event, setEvent] = useState('');
  const manage = can('training.manage');
  const fields: Field[] = [{ name: 'title', label: 'Title', required: true }, { name: 'kind', label: 'Type', type: 'select', options: ['guide', 'template', 'sample', 'video', 'link'].map(k => [k, sentence(k)]) }, { name: 'event_id', label: 'Event', type: 'select', options: [['', 'All events'], ...data.events.map(e => [e.id, e.name] as [string, string])] }, { name: 'url', label: 'Link', help: 'Optional. It has to start with https://' }, { name: 'body', label: 'Text', type: 'textarea', rows: 6 }];
  const clean = (v: Record<string, string>) => ({ title: v.title, kind: v.kind as never, event_id: v.event_id || null, url: v.url, body: v.body });
  const check = (v: Record<string, string>) => (v.url && !/^https:\/\/\S+$/.test(v.url) ? 'The link has to start with https://' : null);
  const list = data.resources.filter(r => (!event || !r.event_id || r.event_id === event) && (!q || `${r.title} ${r.body}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      <div className="filters"><label>Search<input id="library-search" type="search" value={q} onChange={e => setQ(e.target.value)} /></label><label>Event<select id="library-event" value={event} onChange={e => setEvent(e.target.value)}><option value="">All</option>{data.events.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>{manage && <FormButton label="Add resource" className="primary" fields={fields} validate={check} onSave={v => s.insert('resources', clean(v), 'Resource added')} />}</div>
      {list.length ? list.map(r => <details key={r.id} className="doc"><summary><strong>{r.title}</strong> <Badge>{sentence(r.kind)}</Badge> <span className="muted">{r.event_id ? s.eventName(r.event_id) : 'All events'}</span></summary>{r.body && <p className="pre">{r.body}</p>}{/^https:\/\//.test(r.url) && <p><a href={r.url} target="_blank" rel="noopener noreferrer">Open {new URL(r.url).hostname}</a></p>}{manage && <div className="row"><FormButton label="Edit" aria={`Edit ${r.title}`} fields={fields} initial={{ ...r, event_id: r.event_id ?? '' }} validate={check} onSave={v => s.update('resources', r, clean(v), 'Resource updated')} /><ConfirmButton label="Delete" aria={`Delete ${r.title}`} yes="Delete resource" question={`Delete ${r.title}?`} onYes={() => s.remove('resources', r, 'Resource deleted')} /></div>}</details>) : <Empty>Nothing matches.</Empty>}
    </>
  );
}
