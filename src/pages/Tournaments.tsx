import { Badge, ConfirmButton, DataTable, Empty, ExportButton, FormButton, Meter, Page, Panel, Stat, Stats, Tabs, type Field, type Tone } from '../components/ui';
import { go, href } from '../lib/router';
import { finishScore } from '../lib/stats';
import { useStore } from '../lib/store';
import { tournamentStatus } from '../lib/tournament';
import type { Entry, Tournament } from '../lib/types';
import { fmtDay, fmtRange, money, newId, ordinal, plural, relative, sentence, sum, ymd } from '../lib/util';

const STATUS: Record<Tournament['status'], [string, Tone]> = { planning: ['Planning', 'plain'], open: ['Sign-ups open', 'good'], closed: ['Registration closed', 'info'], completed: ['Completed', 'plain'] };
const ENTRY: Record<Entry['status'], Tone> = { requested: 'warn', confirmed: 'good', waitlisted: 'info', dropped: 'plain' };
const TF: Field[] = [
  { name: 'name', label: 'Tournament name', required: true }, { name: 'location', label: 'Location', required: true },
  { name: 'start_date', label: 'First day', type: 'date', required: true }, { name: 'end_date', label: 'Last day', type: 'date', required: true },
  { name: 'registration_deadline', label: 'Team sign-up deadline', type: 'date', required: true, help: 'Set this a few days before the tournament’s own deadline.' },
  { name: 'fee', label: 'Fee per entry ($)', type: 'number', min: 0, step: 0.01, required: true }, { name: 'max_entries', label: 'Most entries we can bring', type: 'number', min: 1, step: 1, required: true },
  { name: 'max_events', label: 'Most events per student', type: 'number', min: 1, max: 10, step: 1, required: true }, { name: 'seats', label: 'Team transportation seats', type: 'number', min: 0, step: 1, required: true, help: 'Seats for students, not counting the driver.' },
  { name: 'entries_per_judge', label: 'Entries covered by each judge', type: 'number', min: 0, step: 1, required: true, help: 'From the invitation. Use 0 if no judges are required.' },
  { name: 'permission_required', label: 'Permission forms are required', type: 'checkbox' }, { name: 'confirmation', label: 'Registration confirmation number', help: 'Fill this in once the tournament confirms your entries.' }, { name: 'notes', label: 'Notes for the team', type: 'textarea' },
];
const checkDates = (v: Record<string, string>) => (v.end_date < v.start_date ? 'The last day can’t be before the first day.' : v.registration_deadline > v.start_date ? 'The deadline has to be on or before the first day.' : null);

export default function Tournaments({ id }: { id: string }) {
  const s = useStore();
  const { data, can, team } = s;
  const t = id && data.tournaments.find(x => x.id === id);
  if (t) return <Detail t={t} key={t.id} />;
  const today = ymd();
  const sorted = [...data.tournaments].sort((a, b) => a.start_date.localeCompare(b.start_date));
  const table = (rows: Tournament[], empty: string) => <DataTable caption="Tournaments" rows={rows} empty={empty} columns={[
    { label: 'Tournament', cell: x => <a href={href('tournaments', x.id)}>{x.name}</a> }, { label: 'Date', cell: x => fmtDay(x.start_date) },
    { label: 'Sign up by', cell: x => (x.registration_deadline >= today && x.status !== 'completed' ? `${fmtDay(x.registration_deadline)} (${relative(x.registration_deadline)})` : 'Closed') },
    { label: 'Entries', num: true, cell: x => { const i = tournamentStatus(data, x); return `${i.confirmed.length} of ${x.max_entries}`; } }, { label: 'Fee', num: true, cell: x => money(x.fee) }, { label: 'Status', cell: x => <Badge tone={STATUS[x.status][1]}>{STATUS[x.status][0]}</Badge> }]} />;
  return (
    <Page title="Tournaments" intro="Sign up, find a partner and see what still needs doing before each trip."
      actions={can('tournaments.manage') && <FormButton label="Add tournament" className="primary" fields={[...TF.slice(0, 3), { name: 'events', label: 'Events offered', type: 'checks', options: data.events.filter(e => e.active).map(e => [e.id, e.name]) }, ...TF.slice(3)]}
        initial={{ fee: team.default_entry_fee, seats: team.default_seats, max_entries: 12, max_events: 2, entries_per_judge: 5, permission_required: true, events: data.events.filter(e => e.active).map(e => e.id) }} validate={v => checkDates(v)}
        onSave={v => s.run(async () => {
          const { events, ...rest } = v; const tid = newId();
          await s.backend.insert('tournaments', [{ ...rest, id: tid, team_id: team.id, status: 'planning', approved: false } as Tournament]);
          if (events.length) await s.backend.insert('tournament_events', events.map((event_id: string) => ({ id: newId(), team_id: team.id, tournament_id: tid, event_id, pattern: '' })));
          go('tournaments', tid);
        }, 'Tournament added. Next, set the event patterns.')} />}>
      <Panel title="Upcoming">{table(sorted.filter(x => x.status !== 'completed'), 'No upcoming tournaments.')}</Panel>
      <Panel title="Completed">{table(sorted.filter(x => x.status === 'completed').reverse(), 'None yet this season.')}</Panel>
    </Page>
  );
}

function Detail({ t }: { t: Tournament }) {
  const s = useStore();
  const { data, can, me } = s;
  const manage = can('tournaments.manage');
  const info = tournamentStatus(data, t);
  const offered = data.tournament_events.filter(x => x.tournament_id === t.id).map(x => ({ ...x, event: data.events.find(e => e.id === x.event_id)! })).filter(x => x.event).sort((a, b) => a.event.sort - b.event.sort);
  const open = t.status === 'open' && t.registration_deadline >= ymd();
  const mine = info.entries.filter(e => (e.member_id === me.id || e.partner_id === me.id) && e.status !== 'dropped');
  const ride = data.participants.find(p => p.tournament_id === t.id && p.member_id === me.id);
  const students = data.members.filter(m => m.role !== 'advisor' && m.status !== 'alumni').sort((a, b) => a.name.localeCompare(b.name));
  const names: [string, string][] = students.map(m => [m.id, m.name]);
  const eventOptions: [string, string][] = offered.map(o => [o.event_id, `${o.event.name}${o.pattern ? ` (Pattern ${o.pattern})` : ''}`]);
  const isDuo = (id: string) => data.events.find(e => e.id === id)?.entry_size === 2;
  const partnerField = (others: [string, string][]): Field => ({ name: 'partner_id', label: 'Partner', type: 'select', options: [['', 'Not sure yet'], ...others], show: v => !!isDuo(v.event_id) });
  const entryRow = (v: Record<string, string>, member_id: string, status: Entry['status']) => ({ tournament_id: t.id, event_id: v.event_id, member_id, partner_id: isDuo(v.event_id) && v.partner_id ? v.partner_id : null, status, created_at: new Date().toISOString() });
  const problemFor = (e: Entry) => info.problems.filter(p => p.entryIds.includes(e.id));

  const steps: [string, boolean, string][] = [
    ['Faculty approval', t.approved, t.approved ? 'Approved' : 'Waiting for the advisor'],
    ['Entry requests', info.requested === 0, info.requested ? `${info.requested} to review` : 'All reviewed'],
    ['Schedule clashes', !info.problems.some(p => p.severity === 'error'), info.problems.filter(p => p.severity === 'error').length ? `${info.problems.filter(p => p.severity === 'error').length} to fix` : 'None'],
    ['Judges', info.judges >= info.judgesNeeded, `${info.judges} of ${info.judgesNeeded} confirmed`],
    ['Seats', info.seatsLeft >= 0 && info.undecided === 0, info.seatsLeft < 0 ? `${-info.seatsLeft} too many riders` : `${plural(info.riders, 'rider')}, ${plural(t.seats, 'seat')}${info.undecided ? `, ${info.undecided} undecided` : ''}`],
    ['Permission forms', info.formsSigned >= info.formsNeeded, t.permission_required ? `${info.formsSigned} of ${info.formsNeeded} signed` : 'Not required'],
    ['Registration', !!t.confirmation, t.confirmation ? `Confirmed: ${t.confirmation}` : 'Not confirmed yet'],
  ];

  const entries = () => (
    <>
      {manage && info.problems.length > 0 && <ul className="alerts">{info.problems.map((p, i) => <li key={i}><Badge tone={p.severity === 'error' ? 'bad' : 'warn'}>{p.severity === 'error' ? 'Clash' : 'Check'}</Badge>{p.text}</li>)}</ul>}
      <div className="row">
        {manage && offered.length > 0 && <FormButton label="Add entry" className="primary" fields={[{ name: 'member_id', label: 'Student', type: 'select', options: names }, { name: 'event_id', label: 'Event', type: 'select', options: eventOptions }, partnerField(names), { name: 'status', label: 'Status', type: 'select', options: [['confirmed', 'Confirmed'], ['waitlisted', 'Waitlisted'], ['requested', 'Requested']] }]} onSave={v => s.insert('entries', entryRow(v, v.member_id, v.status), 'Entry added')} />}
        {manage && <ExportButton name={`entries-${t.start_date}`} rows={() => info.entries.filter(e => e.status !== 'dropped').map(e => ({ event: s.eventName(e.event_id), student: s.nameOf(e.member_id), partner: e.partner_id ? s.nameOf(e.partner_id) : '', status: e.status, fee: t.fee }))} />}
      </div>
      <DataTable caption="Entries" rows={info.entries.filter(e => e.status !== 'dropped')} empty="No one has signed up yet." start={[0, 1]} columns={[
        { label: 'Student', sort: e => s.nameOf(e.member_id), cell: e => s.nameOf(e.member_id) }, { label: 'Event', sort: e => s.eventName(e.event_id), cell: e => s.eventName(e.event_id) },
        { label: 'Partner', cell: e => (!isDuo(e.event_id) ? '' : e.partner_id ? s.nameOf(e.partner_id) : <em>Needs one</em>) },
        { label: 'Status', sort: e => e.status, cell: e => <><Badge tone={ENTRY[e.status]}>{sentence(e.status)}</Badge>{manage && problemFor(e).some(p => p.severity === 'error') && <> <Badge tone="bad">Clash</Badge></>}</> },
        ...(manage ? [{ label: '', cell: (e: Entry) => <div className="row tight">
          {e.status !== 'confirmed' && <button className="quiet" aria-label={`Confirm ${s.nameOf(e.member_id)}, ${s.eventName(e.event_id)}`} onClick={() => s.update('entries', e, { status: 'confirmed' }, 'Entry confirmed')}>Confirm</button>}
          {e.status !== 'waitlisted' && <button className="quiet" aria-label={`Waitlist ${s.nameOf(e.member_id)}, ${s.eventName(e.event_id)}`} onClick={() => s.update('entries', e, { status: 'waitlisted' }, 'Moved to the waitlist')}>Waitlist</button>}
          {isDuo(e.event_id) && <FormButton label="Partner" aria={`Set partner for ${s.nameOf(e.member_id)}`} className="quiet" fields={[{ name: 'partner_id', label: 'Partner', type: 'select', options: [['', 'None yet'], ...names.filter(([id]) => id !== e.member_id)] }]} initial={{ partner_id: e.partner_id ?? '' }} onSave={v => s.update('entries', e, { partner_id: v.partner_id || null }, 'Partner saved')} />}
          <button className="quiet danger" aria-label={`Drop ${s.nameOf(e.member_id)}, ${s.eventName(e.event_id)}`} onClick={() => s.update('entries', e, { status: 'dropped' }, 'Entry dropped')}>Drop</button></div> }] : []),
      ]} />
    </>
  );
  const travel = () => {
    const rows = data.participants.filter(p => p.tournament_id === t.id && info.going.has(p.member_id));
    return (
      <>
        <Meter label="Seats used" value={info.riders} max={t.seats} text={`${info.riders} of ${t.seats}`} />
        {info.seatsLeft < 0 && <p className="error">More riders than seats. Ask the advisor about a second approved driver before confirming anyone else.</p>}
        <DataTable caption="Travel and permission forms" rows={rows} empty="No one to travel yet." columns={[
          { label: 'Student', sort: p => s.nameOf(p.member_id), cell: p => s.nameOf(p.member_id) },
          { label: 'Permission form', cell: p => <select aria-label={`Permission form, ${s.nameOf(p.member_id)}`} value={p.permission} onChange={e => s.update('participants', p, { permission: e.target.value as never }, 'Saved')}><option value="needed">Not sent</option><option value="sent">Sent home</option><option value="signed">Signed</option></select> },
          { label: 'Getting there', cell: p => <select aria-label={`Transportation, ${s.nameOf(p.member_id)}`} value={p.transport} onChange={e => s.update('participants', p, { transport: e.target.value as never }, 'Saved')}><option value="undecided">Undecided</option><option value="team">Team vehicle</option><option value="own">Own family</option></select> },
          { label: 'Attended', cell: p => <select aria-label={`Attended, ${s.nameOf(p.member_id)}`} value={String(p.attended)} onChange={e => s.update('participants', p, { attended: e.target.value === 'null' ? null : e.target.value === 'true' }, 'Saved')}><option value="null">Not yet</option><option value="true">Yes</option><option value="false">No</option></select> },
        ]} />
        <p className="muted">Keep the signed paper forms with the advisor. This page only tracks whether each one is in.</p>
      </>);
  };
  const judges = () => {
    const rows = data.judges.filter(j => j.tournament_id === t.id);
    return (
      <>
        <p>{info.judgesNeeded ? `${plural(info.entries.filter(e => e.status === 'confirmed' || e.status === 'requested').length, 'entry', 'entries')} at one judge per ${t.entries_per_judge} means we need ${plural(info.judgesNeeded, 'judge')}. ${info.judges} confirmed.` : 'No judges are required.'}</p>
        <div className="row"><FormButton label="Add judge" className="primary" fields={[{ name: 'name', label: 'Name', required: true }, { name: 'kind', label: 'Who they are', type: 'select', options: [['parent', 'Parent'], ['alumni', 'Alumni'], ['teacher', 'Teacher'], ['hired', 'Hired']] }, { name: 'confirmed', label: 'They’ve said yes', type: 'checkbox' }]} onSave={v => s.insert('judges', { tournament_id: t.id, name: v.name, kind: v.kind, confirmed: v.confirmed }, 'Judge added')} /></div>
        <DataTable caption="Judges" rows={rows} empty="No judges yet." columns={[{ label: 'Name', cell: j => j.name }, { label: 'Who', cell: j => sentence(j.kind) }, { label: 'Status', cell: j => <Badge tone={j.confirmed ? 'good' : 'warn'}>{j.confirmed ? 'Confirmed' : 'Asked'}</Badge> }, { label: '', cell: j => <div className="row tight"><button className="quiet" onClick={() => s.update('judges', j, { confirmed: !j.confirmed }, 'Saved')}>{j.confirmed ? 'Unconfirm' : 'Confirm'}</button><button className="quiet danger" aria-label={`Remove ${j.name}`} onClick={() => s.remove('judges', j, 'Judge removed')}>Remove</button></div> }]} />
      </>);
  };
  const budget = () => {
    const lines = data.budget_lines.filter(b => b.tournament_id === t.id);
    const spent = data.transactions.filter(x => x.tournament_id === t.id && x.kind === 'expense');
    const actual = (c: string) => sum(spent.filter(x => x.category === c).map(x => x.amount));
    const categories = [...new Set([...lines.map(l => l.category), ...spent.map(x => x.category)])];
    return (
      <>
        <Stats><Stat label="Planned" value={money(sum(lines.map(l => l.planned)))} />{can('finance.view') && <Stat label="Spent" value={money(sum(spent.map(x => x.amount)))} />}<Stat label="Confirmed entry fees" value={money(info.entryCost)} note={`${info.confirmed.length} × ${money(t.fee)}`} /></Stats>
        {can('finance.manage') && <div className="row"><FormButton label="Add budget line" className="primary" fields={[{ name: 'category', label: 'Category', type: 'select', options: ['Entry fees', 'Travel', 'Food', 'Judges', 'Supplies'].map(c => [c, c]) }, { name: 'planned', label: 'Planned amount ($)', type: 'number', min: 0, step: 0.01, required: true }]} onSave={v => { const had = lines.find(l => l.category === v.category); return had ? s.update('budget_lines', had, { planned: v.planned }, 'Budget updated') : s.insert('budget_lines', { tournament_id: t.id, category: v.category, planned: v.planned }, 'Budget line added'); }} /></div>}
        <DataTable<{ id: string; planned: number; actual: number }> caption="Tournament budget" rows={categories.map(c => ({ id: c, planned: sum(lines.filter(l => l.category === c).map(l => l.planned)), actual: actual(c) }))} empty="No budget yet." columns={[{ label: 'Category', cell: r => r.id }, { label: 'Planned', num: true, cell: r => money(r.planned) }, ...(can('finance.view') ? [{ label: 'Spent', num: true, cell: (r: { actual: number }) => money(r.actual) }, { label: 'Left', num: true, cell: (r: { planned: number; actual: number }) => money(r.planned - r.actual) }] : [])]} />
      </>);
  };
  const results = () => {
    const rows = data.results.filter(r => r.tournament_id === t.id);
    const RF: Field[] = [{ name: 'place', label: 'Final place', type: 'number', min: 1, step: 1 }, { name: 'field_size', label: 'Entries in the event', type: 'number', min: 1, step: 1 }, { name: 'prelim_wins', label: 'Prelim wins (debate)', type: 'number', min: 0, step: 1 }, { name: 'prelim_losses', label: 'Prelim losses (debate)', type: 'number', min: 0, step: 1 }, { name: 'prelim_rank_avg', label: 'Average prelim rank (speech)', type: 'number', min: 1, step: 0.01 }, { name: 'elim_round', label: 'Furthest round', type: 'select', options: [['none', 'Prelims only'], ['octafinals', 'Octafinals'], ['quarterfinals', 'Quarterfinals'], ['semifinals', 'Semifinals'], ['finals', 'Finals']] }, { name: 'award', label: 'Award' }, { name: 'qualified_for', label: 'Qualified for', help: 'For example, “State championship”.' }];
    const recorded = new Set(rows.map(r => r.event_id + r.member_id));
    const left = info.confirmed.filter(e => !recorded.has(e.event_id + e.member_id));
    const clean = (v: Record<string, any>) => ({ place: v.place, field_size: v.field_size, prelim_wins: v.prelim_wins, prelim_losses: v.prelim_losses, prelim_rank_avg: v.prelim_rank_avg, elim_round: v.elim_round, award: v.award, qualified_for: v.qualified_for }); // eslint-disable-line
    const check = (v: Record<string, any>) => (v.place && v.field_size && v.place > v.field_size ? 'The place can’t be higher than the number of entries.' : null); // eslint-disable-line
    return (
      <>
        <div className="row">
          {manage && left.length > 0 && <FormButton label="Record result" className="primary" validate={check} fields={[{ name: 'entry', label: 'Entry', type: 'select', options: left.map(e => [e.id, `${s.nameOf(e.member_id)}, ${s.eventName(e.event_id)}`]) }, ...RF]} onSave={v => { const e = left.find(x => x.id === v.entry)!; return s.insert('results', { tournament_id: t.id, event_id: e.event_id, member_id: e.member_id, partner_id: e.partner_id, ...clean(v) } as never, 'Result saved'); }} />}
          <ExportButton name={`results-${t.start_date}`} rows={() => rows.map(r => ({ event: s.eventName(r.event_id), student: s.nameOf(r.member_id), partner: r.partner_id ? s.nameOf(r.partner_id) : '', ...clean(r) }))} />
        </div>
        <DataTable caption="Results" rows={rows} empty="Results show up here after the tournament." start={[2, 1]} columns={[
          { label: 'Student', sort: r => s.nameOf(r.member_id), cell: r => `${s.nameOf(r.member_id)}${r.partner_id ? ` and ${s.nameOf(r.partner_id)}` : ''}` }, { label: 'Event', sort: r => s.eventName(r.event_id), cell: r => s.eventName(r.event_id) }, { label: 'Place', sort: r => r.place ?? 999, cell: r => (r.place ? `${ordinal(r.place)} of ${r.field_size ?? '?'}` : '') },
          { label: 'Prelims', cell: r => (r.prelim_wins !== null ? `${r.prelim_wins} wins, ${r.prelim_losses ?? 0} losses` : r.prelim_rank_avg !== null ? `Average rank ${r.prelim_rank_avg}` : '') }, { label: 'Reached', cell: r => (r.elim_round === 'none' ? 'Prelims' : sentence(r.elim_round)) }, { label: 'Award', cell: r => r.award }, { label: 'Field beaten', num: true, sort: r => finishScore(r) ?? -1, cell: r => (finishScore(r) === null ? '' : `${finishScore(r)}%`) },
          ...(manage ? [{ label: '', cell: (r: typeof rows[number]) => <FormButton label="Edit" aria={`Edit result for ${s.nameOf(r.member_id)}`} className="quiet" fields={RF} validate={check} initial={r} onSave={v => s.update('results', r, clean(v) as never, 'Result saved')} /> }] : [])]} />
      </>);
  };
  const events = () => (
    <>
      <p>Events in the same pattern run at the same time. Copy the patterns from the tournament invitation, and Forensica will catch clashes.</p>
      {manage && <div className="row"><FormButton label="Choose events" fields={[{ name: 'ids', label: 'Events offered', type: 'checks', options: data.events.filter(e => e.active).map(e => [e.id, e.name]) }]} initial={{ ids: offered.map(o => o.event_id) }} onSave={v => s.run(async () => {
        for (const o of offered.filter(o => !v.ids.includes(o.event_id))) { if (info.entries.some(e => e.event_id === o.event_id)) throw new Error(`${o.event.name} has entries, so it can’t be removed.`); await s.backend.remove('tournament_events', { id: o.id, team_id: o.team_id, tournament_id: o.tournament_id, event_id: o.event_id, pattern: o.pattern }); }
        const added = v.ids.filter((x: string) => !offered.some(o => o.event_id === x));
        if (added.length) await s.backend.insert('tournament_events', added.map((event_id: string) => ({ id: newId(), team_id: t.team_id, tournament_id: t.id, event_id, pattern: '' })));
      }, 'Events saved')} /></div>}
      <DataTable caption="Events offered" rows={offered} empty="No events chosen yet." columns={[{ label: 'Event', cell: o => o.event.name }, { label: 'Pattern', cell: o => (manage ? <select aria-label={`Pattern for ${o.event.name}`} value={o.pattern} onChange={e => s.update('tournament_events', data.tournament_events.find(x => x.id === o.id)!, { pattern: e.target.value }, 'Pattern saved')}><option value="">No pattern</option>{['A', 'B', 'C', 'D'].map(p => <option key={p}>{p}</option>)}</select> : o.pattern || 'None') }, { label: 'Entries', num: true, cell: o => info.entries.filter(e => e.event_id === o.event_id && e.status === 'confirmed').length }]} />
    </>
  );

  return (
    <Page title={t.name} intro={<>{fmtRange(t.start_date, t.end_date)} at {t.location} <Badge tone={STATUS[t.status][1]}>{STATUS[t.status][0]}</Badge></>}
      actions={<>
        <a className="button" href={href('tournaments')}>All tournaments</a>
        {!t.approved && can('approve') && <button className="primary" onClick={() => s.update('tournaments', t, { approved: true }, 'Tournament approved')}>Approve tournament</button>}
        {manage && t.approved && t.status !== 'completed' && <FormButton label="Change status" fields={[{ name: 'status', label: 'Status', type: 'select', options: Object.entries(STATUS).map(([k, [l]]) => [k, l]) }]} initial={t} onSave={v => s.update('tournaments', t, { status: v.status }, 'Status changed')} />}
        {manage && <FormButton label="Edit" title={`Edit ${t.name}`} fields={TF} initial={t} validate={v => checkDates(v)} onSave={v => s.update('tournaments', t, Object.fromEntries(TF.map(f => [f.name, v[f.name]])), 'Tournament updated')} />}
        {manage && t.status !== 'completed' && <ConfirmButton label="Delete" yes="Delete tournament" question={`Delete ${t.name} with all its entries, forms and judges? This can’t be undone.`} onYes={async () => { const ok = await s.remove('tournaments', t, 'Tournament deleted'); if (ok) go('tournaments'); return ok; }} />}
      </>}>
      {t.notes && <p className="note">{t.notes}</p>}
      {t.status !== 'completed' && me.role !== 'advisor' && <Panel title="Your entries" action={open && offered.length > 0 && <FormButton label="Sign up" className="primary" title={`Sign up for ${t.name}`} intro={`Sign-ups close ${fmtDay(t.registration_deadline)}. The coordinator confirms each request.`} fields={[{ name: 'event_id', label: 'Event', type: 'select', options: eventOptions }, partnerField(names.filter(([id]) => id !== me.id))]} onSave={v => s.insert('entries', entryRow(v, me.id, 'requested'), 'Request sent to the coordinator')} />}>
        {mine.length ? <ul className="list">{mine.map(e => <li key={e.id}><div><strong>{s.eventName(e.event_id)}</strong><span>{e.partner_id ? `with ${s.nameOf(e.partner_id === me.id ? e.member_id : e.partner_id)}` : isDuo(e.event_id) ? 'Needs a partner' : 'Individual event'}</span>{problemFor(e).map((p, i) => <span key={i} className="error">{p.text}</span>)}</div><Badge tone={ENTRY[e.status]}>{sentence(e.status)}</Badge>{e.status !== 'confirmed' && e.member_id === me.id && <button className="quiet danger" aria-label={`Withdraw from ${s.eventName(e.event_id)}`} onClick={() => s.remove('entries', e, 'Request withdrawn')}>Withdraw</button>}</li>)}</ul>
          : <Empty>{open ? 'You haven’t signed up yet.' : t.status === 'planning' ? 'Sign-ups haven’t opened yet.' : 'Sign-ups are closed.'}</Empty>}
        {ride && info.going.has(me.id) && <div className="row"><label className="inline">How are you getting there?<select id="my-ride" value={ride.transport} onChange={e => s.update('participants', ride, { transport: e.target.value as never }, 'Saved')}><option value="undecided">Not sure yet</option><option value="team">Team vehicle</option><option value="own">My family</option></select></label>{t.permission_required && <span>Permission form: <Badge tone={ride.permission === 'signed' ? 'good' : 'warn'}>{ride.permission === 'signed' ? 'Signed' : ride.permission === 'sent' ? 'Waiting for your signed copy' : 'Not sent yet'}</Badge></span>}</div>}
      </Panel>}
      {manage && t.status !== 'completed' && <Panel title="Ready to go?"><ul className="steps">{steps.map(([name, ok, text]) => <li key={name}><Badge tone={ok ? 'good' : 'warn'}>{ok ? 'Done' : 'To do'}</Badge><strong>{name}</strong><span>{text}</span></li>)}</ul></Panel>}
      <Panel><Tabs label="Tournament details" tabs={[
        ...(t.status === 'completed' ? [{ id: 'results', label: 'Results', body: results }] : []),
        { id: 'entries', label: `Entries (${info.confirmed.length})`, body: entries }, { id: 'events', label: 'Events and patterns', body: events },
        ...(manage ? [{ id: 'travel', label: 'Travel and forms', body: travel }, { id: 'judges', label: 'Judges', body: judges }] : []),
        ...(manage || can('finance.view') ? [{ id: 'budget', label: 'Budget', body: budget }] : []),
        ...(t.status !== 'completed' ? [{ id: 'results', label: 'Results', body: results }] : []),
      ]} /></Panel>
    </Page>
  );
}
