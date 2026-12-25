import { useState } from 'react';
import { Bars, Lines } from '../components/charts';
import { Badge, DataTable, Empty, ExportButton, Page, Panel, Stat, Stats } from '../components/ui';
import { href } from '../lib/router';
import { byTournament, finishScore, resultsOf } from '../lib/stats';
import { useStore } from '../lib/store';
import { fmtShort, mean, ordinal, plural, sentence } from '../lib/util';

const round = (n: number | null) => (n === null ? null : Math.round(n));
export default function Analytics() {
  const s = useStore();
  const { data, me } = s;
  const [event, setEvent] = useState('');
  const results = data.results.filter(r => !event || r.event_id === event);
  const trips = byTournament(data, results);
  const students = [...new Set(data.results.flatMap(r => [r.member_id, r.partner_id]))].filter(x => x !== null);
  const [who, setWho] = useState(students.includes(me.id) ? me.id : students[0] ?? '');
  if (!data.results.length) return <Page title="Analytics"><Panel><Empty>Record results on a tournament’s page and the charts will fill in.</Empty></Panel></Page>;
  const scores = (list: typeof results) => list.map(finishScore).filter(x => x !== null);
  const events = [...new Set(results.map(r => r.event_id))].map(id => { const list = results.filter(r => r.event_id === id); return { id, name: s.eventName(id), entries: list.length, avg: round(mean(scores(list))), best: Math.min(...list.map(r => r.place ?? 999)), out: list.filter(r => r.elim_round !== 'none').length, awards: list.filter(r => r.award).length }; }).sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0));
  const growth = students.map(id => { const list = resultsOf({ ...data, results }, id).map(r => ({ d: data.tournaments.find(t => t.id === r.tournament_id)?.start_date ?? '', v: finishScore(r) })).filter(x => x.v !== null).sort((a, b) => a.d.localeCompare(b.d)); const at = (d?: string) => mean(list.filter(x => x.d === d).map(x => x.v!)); const first = round(at(list[0]?.d)), last = round(at(list.at(-1)?.d)); return { id, name: s.nameOf(id), trips: new Set(list.map(x => x.d)).size, first, last, change: first !== null && last !== null && list[0].d !== list.at(-1)!.d ? last - first : null }; }).filter(g => g.trips);
  const own = resultsOf(data, who).map(r => ({ r, t: data.tournaments.find(t => t.id === r.tournament_id)! })).filter(x => x.t).sort((a, b) => a.t.start_date.localeCompare(b.t.start_date));
  const wins = results.reduce((n, r) => n + (r.prelim_wins ?? 0), 0), losses = results.reduce((n, r) => n + (r.prelim_losses ?? 0), 0);
  const qualified = data.results.filter(r => r.qualified_for);
  return (
    <Page title="Analytics" intro="“Field beaten” is the share of an event a student finished ahead of. First place is 100% and last is 0%, so a big field and a small one compare fairly."
      actions={<ExportButton name="results" rows={() => results.map(r => ({ tournament: data.tournaments.find(t => t.id === r.tournament_id)?.name, event: s.eventName(r.event_id), student: s.nameOf(r.member_id), partner: r.partner_id ? s.nameOf(r.partner_id) : '', place: r.place, field_size: r.field_size, field_beaten_percent: finishScore(r), prelim_wins: r.prelim_wins, prelim_losses: r.prelim_losses, average_rank: r.prelim_rank_avg, furthest_round: r.elim_round, award: r.award, qualified_for: r.qualified_for }))} />}>
      <div className="filters"><label>Event<select id="analytics-event" value={event} onChange={e => setEvent(e.target.value)}><option value="">All events</option>{data.events.filter(e => data.results.some(r => r.event_id === e.id)).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label></div>
      <Stats><Stat label="Entries" value={results.length} note={plural(trips.length, 'tournament')} /><Stat label="Reached elimination rounds" value={results.filter(r => r.elim_round !== 'none').length} /><Stat label="Awards" value={results.filter(r => r.award).length} /><Stat label="Debate prelim record" value={wins + losses ? `${wins}–${losses}` : 'None'} /></Stats>
      <div className="grid two">
        <Panel title="Average field beaten"><Lines title="Average field beaten" min={0} max={100} format={n => `${Math.round(n)}%`} labels={trips.map(t => fmtShort(t.tournament.start_date))} series={[{ name: 'Field beaten', values: trips.map(t => round(t.average)) }]} /></Panel>
        <Panel title="Participation"><Lines title="Participation" labels={trips.map(t => fmtShort(t.tournament.start_date))} series={[{ name: 'Students', values: trips.map(t => t.students) }, { name: 'Entries in elimination rounds', values: trips.map(t => t.outrounds) }]} /></Panel>
        <Panel title="By event"><Bars max={100} rows={events.filter(e => e.avg !== null).map(e => ({ label: e.name, value: e.avg!, note: ` ${plural(e.entries, 'entry', 'entries')}` }))} format={n => `${n}%`} /></Panel>
        <Panel title="One student over time" action={<label className="inline">Student<select id="analytics-student" value={who} onChange={e => setWho(e.target.value)}>{students.map(id => [id, s.nameOf(id)]).sort((a, b) => a[1].localeCompare(b[1])).map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>}>
          <Lines title="Field beaten by one student" min={0} max={100} format={n => `${Math.round(n)}%`} labels={own.map(x => fmtShort(x.t.start_date))} series={[{ name: 'Field beaten', values: own.map(x => finishScore(x.r)) }]} />
          <ul className="list">{own.map(({ r, t }) => <li key={r.id}><div><strong>{s.eventName(r.event_id)}</strong><span>{t.name}</span></div><span>{r.place ? `${ordinal(r.place)} of ${r.field_size ?? '?'}` : ''}</span></li>)}</ul></Panel>
        <Panel title="Growth" className="wide"><p className="muted">From each student’s first tournament to their latest.</p><DataTable caption="Growth by student" rows={growth} start={[4, -1]} columns={[{ label: 'Student', sort: g => g.name, cell: g => <a href={href('members', g.id)}>{g.name}</a> }, { label: 'Tournaments', num: true, sort: g => g.trips, cell: g => g.trips }, { label: 'First', num: true, cell: g => `${g.first}%` }, { label: 'Latest', num: true, sort: g => g.last ?? 0, cell: g => `${g.last}%` }, { label: 'Change', num: true, sort: g => g.change ?? -999, cell: g => (g.change === null ? 'One so far' : `${g.change > 0 ? '+' : ''}${g.change} points`) }]} /></Panel>
        <Panel title="Awards"><ul className="list">{results.filter(r => r.award).sort((a, b) => (a.place ?? 99) - (b.place ?? 99)).map(r => <li key={r.id}><div><strong>{s.nameOf(r.member_id)}{r.partner_id && ` and ${s.nameOf(r.partner_id)}`}</strong><span>{s.eventName(r.event_id)}, {data.tournaments.find(t => t.id === r.tournament_id)?.name}</span></div><Badge tone="info">{r.award}</Badge></li>)}</ul>{!results.some(r => r.award) && <Empty>No awards in this event yet.</Empty>}</Panel>
        <Panel title="Qualification tracker">{qualified.length ? <ul className="list">{qualified.map(r => <li key={r.id}><div><strong>{s.nameOf(r.member_id)}{r.partner_id && ` and ${s.nameOf(r.partner_id)}`}</strong><span>{s.eventName(r.event_id)}, reached {r.elim_round === 'none' ? 'prelims' : sentence(r.elim_round).toLowerCase()} at {data.tournaments.find(t => t.id === r.tournament_id)?.name}</span></div><Badge tone="good">{r.qualified_for}</Badge></li>)}</ul> : <Empty>No qualifications yet.</Empty>}<p className="muted">Fill in “Qualified for” when you record a result. Check each qualification with the league.</p></Panel>
      </div>
    </Page>
  );
}
