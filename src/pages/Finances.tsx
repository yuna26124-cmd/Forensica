import { Lines } from '../components/charts';
import { Badge, ConfirmButton, DataTable, Empty, ExportButton, FormButton, Meter, Page, Panel, Stat, Stats, Tabs, type Field, type Tone } from '../components/ui';
import { saveFile } from '../lib/download';
import { thisSeasonStart } from '../lib/stats';
import { useStore } from '../lib/store';
import type { Dues, Reimbursement } from '../lib/types';
import { fmtDay, fmtShort, money, newId, sentence, sum, ymd } from '../lib/util';

const DUES: Record<Dues['status'], Tone> = { paid: 'good', partial: 'warn', unpaid: 'bad', waived: 'info' };
const REIMB: Record<Reimbursement['status'], Tone> = { submitted: 'warn', approved: 'info', paid: 'good', denied: 'plain' };
const CATEGORIES = ['Dues', 'Fundraising', 'Donations', 'Entry fees', 'Travel', 'Food', 'Judges', 'Supplies', 'Memberships', 'Reimbursement', 'Other'];

export default function Finances() {
  const s = useStore();
  const { data, me, can } = s;
  const myDues = data.dues.filter(d => d.member_id === me.id);
  return (
    <Page title="Finances" intro="Forensica records money but never moves it. Payments still go through the school.">
      {can('finance.view') ? <Books /> : null}
      <div className="grid two">
        {me.role !== 'advisor' && <Panel title="Your dues">{myDues.length ? <ul className="list">{myDues.map(d => <li key={d.id}><div><strong>{d.season} season</strong><span>{d.status === 'waived' ? 'Nothing owed' : `${money(d.paid)} of ${money(d.amount)} paid`}</span></div><Badge tone={DUES[d.status]}>{sentence(d.status)}</Badge></li>)}</ul> : <Empty>No dues on record.</Empty>}<p className="muted">If dues are a problem, tell the faculty advisor. Waivers are private.</p></Panel>}
        <Panel title="Your reimbursement requests" action={<FormButton label="Ask for a reimbursement" fields={[{ name: 'description', label: 'What did you buy, and why?', required: true, maxLength: 200 }, { name: 'amount', label: 'Amount ($)', type: 'number', min: 0.01, max: 5000, step: 0.01, required: true }, { name: 'tournament_id', label: 'For a tournament?', type: 'select', options: [['', 'No'], ...data.tournaments.map(t => [t.id, t.name] as [string, string])] }]} intro="Hand your receipt to the treasurer. The faculty advisor approves every request." onSave={v => s.insert('reimbursements', { member_id: me.id, amount: v.amount, description: v.description, requested_on: ymd(), status: 'submitted', tournament_id: v.tournament_id || null }, 'Request sent')} />}>
          <ReimbursementTable rows={data.reimbursements.filter(r => r.member_id === me.id)} own />
        </Panel>
      </div>
    </Page>
  );
}

function ReimbursementTable({ rows, own }: { rows: Reimbursement[]; own?: boolean }) {
  const s = useStore();
  const pay = (r: Reimbursement) => s.run(async () => {
    await s.backend.update('reimbursements', r, { status: 'paid' });
    await s.backend.insert('transactions', [{ id: newId(), team_id: r.team_id, occurred_on: ymd(), kind: 'expense', category: 'Reimbursement', amount: r.amount, description: r.description, tournament_id: r.tournament_id, fundraiser_id: null }]);
  }, 'Marked paid and added to the ledger');
  return <DataTable caption="Reimbursements" rows={rows} empty="No requests." columns={[
    ...(own ? [] : [{ label: 'Who', cell: (r: Reimbursement) => s.nameOf(r.member_id) }]), { label: 'For', cell: r => r.description }, { label: 'Amount', num: true, cell: r => money(r.amount) }, { label: 'Asked', cell: r => fmtShort(r.requested_on) }, { label: 'Status', cell: r => <Badge tone={REIMB[r.status]}>{sentence(r.status)}</Badge> },
    { label: '', cell: r => <div className="row tight">
      {!own && r.status === 'submitted' && s.can('approve') && r.member_id !== s.me.id && <><button className="quiet" onClick={() => s.update('reimbursements', r, { status: 'approved' }, 'Approved')}>Approve</button><button className="quiet danger" onClick={() => s.update('reimbursements', r, { status: 'denied' }, 'Denied')}>Deny</button></>}
      {!own && r.status === 'approved' && s.can('finance.manage') && <button className="quiet" onClick={() => pay(r)}>Mark paid</button>}
      {own && r.status === 'submitted' && <button className="quiet danger" onClick={() => s.remove('reimbursements', r, 'Request withdrawn')}>Withdraw</button>}</div> }]} />;
}

function Books() {
  const s = useStore();
  const { data, team, can } = s;
  const manage = can('finance.manage');
  const start = ymd(thisSeasonStart());
  const season = data.transactions.filter(t => t.occurred_on >= start).sort((a, b) => a.occurred_on.localeCompare(b.occurred_on));
  const total = (kind: string, list = season) => sum(list.filter(t => t.kind === kind).map(t => t.amount));
  const balance = sum(data.transactions.map(t => (t.kind === 'income' ? t.amount : -t.amount)));
  const dues = data.dues.filter(d => d.season === team.season);
  const owed = sum(dues.filter(d => d.status !== 'waived').map(d => Math.max(0, d.amount - d.paid)));
  const nameOf = (d: Dues) => s.nameOf(d.member_id);
  const byCategory = (kind: string) => [...new Set(season.filter(t => t.kind === kind).map(t => t.category))].map(c => ({ id: c, amount: sum(season.filter(t => t.kind === kind && t.category === c).map(t => t.amount)) })).sort((a, b) => b.amount - a.amount);
  let running = sum(data.transactions.filter(t => t.occurred_on < start).map(t => (t.kind === 'income' ? t.amount : -t.amount)));
  const days = [...new Set(season.map(t => t.occurred_on))].map(d => { running = sum([running, ...season.filter(t => t.occurred_on === d).map(t => (t.kind === 'income' ? t.amount : -t.amount))]); return { d, balance: running }; });
  const TX: Field[] = [{ name: 'kind', label: 'Type', type: 'select', options: [['income', 'Income'], ['expense', 'Expense']] }, { name: 'occurred_on', label: 'Date', type: 'date', required: true }, { name: 'category', label: 'Category', type: 'select', options: CATEGORIES.map(c => [c, c]) }, { name: 'amount', label: 'Amount ($)', type: 'number', min: 0.01, step: 0.01, required: true }, { name: 'description', label: 'Description', required: true, help: 'Don’t name a student here.' },
    { name: 'tournament_id', label: 'Tournament', type: 'select', options: [['', 'None'], ...data.tournaments.map(t => [t.id, t.name] as [string, string])] }, { name: 'fundraiser_id', label: 'Fundraiser', type: 'select', options: [['', 'None'], ...data.fundraisers.map(f => [f.id, f.name] as [string, string])], show: v => v.kind === 'income' }];
  const tx = (v: Record<string, any>) => ({ kind: v.kind, occurred_on: v.occurred_on, category: v.category, amount: v.amount, description: v.description, tournament_id: v.tournament_id || null, fundraiser_id: (v.kind === 'income' && v.fundraiser_id) || null }); // eslint-disable-line
  const pay = (d: Dues, amount: number) => s.run(async () => {
    await s.backend.update('dues', d, { paid: sum([d.paid, amount]), paid_on: ymd() });
    await s.backend.insert('transactions', [{ id: newId(), team_id: team.id, occurred_on: ymd(), kind: 'income', category: 'Dues', amount, description: 'Dues payment', tournament_id: null, fundraiser_id: null }]);
  }, 'Payment recorded');
  const missing = data.members.filter(m => m.role !== 'advisor' && m.status !== 'alumni' && !dues.some(d => d.member_id === m.id));

  const report = () => {
    const line = (l: string, n: number) => `${l.padEnd(28)}${money(n).padStart(12)}`;
    return [`TREASURER REPORT`, team.name, `Season ${team.season}, prepared ${fmtDay(ymd(), true)}`, '', line('Balance on hand', balance), '', 'INCOME', ...byCategory('income').map(c => line(c.id, c.amount)), line('Total income', total('income')), '', 'EXPENSES', ...byCategory('expense').map(c => line(c.id, c.amount)), line('Total expenses', total('expense')), '', 'DUES', line('Collected', sum(dues.map(d => d.paid))), line('Still owed', owed), `${dues.filter(d => d.status === 'paid').length} paid, ${dues.filter(d => d.status === 'partial').length} partly paid, ${dues.filter(d => d.status === 'unpaid').length} unpaid, ${dues.filter(d => d.status === 'waived').length} waived`, '', 'TOURNAMENT BUDGETS',
      ...data.tournaments.filter(t => data.budget_lines.some(b => b.tournament_id === t.id)).map(t => `${t.name}: planned ${money(sum(data.budget_lines.filter(b => b.tournament_id === t.id).map(b => b.planned)))}, spent ${money(sum(season.filter(x => x.tournament_id === t.id && x.kind === 'expense').map(x => x.amount)))}`), '', 'WAITING FOR REIMBURSEMENT', line('Approved, not yet paid', sum(data.reimbursements.filter(r => r.status === 'approved').map(r => r.amount))), line('Waiting for approval', sum(data.reimbursements.filter(r => r.status === 'submitted').map(r => r.amount))), '', 'Compare the balance with the school account statement before sharing.'].join('\n');
  };
  return (
    <>
      <Stats><Stat label="Balance on hand" value={money(balance)} /><Stat label="Income this season" value={money(total('income'))} /><Stat label="Spent this season" value={money(total('expense'))} /><Stat label="Dues still owed" value={money(owed)} note={`${dues.filter(d => d.status === 'unpaid' || d.status === 'partial').length} members`} /></Stats>
      <Panel><Tabs label="Finances" tabs={[
        { id: 'summary', label: 'Summary', body: () => <>
          {days.length > 1 && <Lines title="Balance over the season" labels={days.map(d => fmtShort(d.d))} series={[{ name: 'Balance', values: days.map(d => d.balance) }]} format={n => money(Math.round(n))} min={Math.min(0, ...days.map(d => d.balance))} />}
          <div className="grid two">{(['income', 'expense'] as const).map(k => <div key={k}><h3>{k === 'income' ? 'Where money came from' : 'Where money went'}</h3>{byCategory(k).map(c => <Meter key={c.id} label={c.id} value={c.amount} max={total(k)} text={money(c.amount)} />)}</div>)}</div></> },
        { id: 'dues', label: 'Dues', body: () => <>
          <div className="row"><ExportButton name="dues" rows={() => dues.map(d => ({ student: nameOf(d), season: d.season, amount: d.amount, paid: d.paid, status: d.status, paid_on: d.paid_on }))} />
            {manage && missing.length > 0 && <button onClick={() => s.insertMany('dues', missing.map(m => ({ member_id: m.id, season: team.season, amount: team.default_dues, paid: 0, status: 'unpaid' as const, paid_on: null })), 'Dues records created')}>Create {missing.length} missing {missing.length === 1 ? 'record' : 'records'} at {money(team.default_dues)}</button>}</div>
          <DataTable caption="Dues" rows={dues} start={[0, 1]} columns={[{ label: 'Student', sort: nameOf, cell: nameOf }, { label: 'Owed', num: true, cell: d => money(d.amount) }, { label: 'Paid', num: true, sort: d => d.paid, cell: d => money(d.paid) }, { label: 'Status', sort: d => d.status, cell: d => <Badge tone={DUES[d.status]}>{sentence(d.status)}</Badge> },
            ...(manage ? [{ label: '', cell: (d: Dues) => <div className="row tight">{(d.status === 'unpaid' || d.status === 'partial') && <FormButton label="Record payment" aria={`Record payment for ${nameOf(d)}`} className="quiet" fields={[{ name: 'amount', label: 'Amount received ($)', type: 'number', min: 0.01, max: d.amount - d.paid, step: 0.01, required: true }]} initial={{ amount: d.amount - d.paid }} onSave={v => pay(d, v.amount)} />}
              {d.status === 'waived' ? <button className="quiet" onClick={() => s.update('dues', d, { status: 'unpaid' }, 'Waiver removed')}>Remove waiver</button> : d.status !== 'paid' && <button className="quiet" aria-label={`Waive dues for ${nameOf(d)}`} onClick={() => s.update('dues', d, { status: 'waived' }, 'Dues waived')}>Waive</button>}</div> }] : [])]} /></> },
        { id: 'ledger', label: 'Income and expenses', body: () => <>
          <div className="row">{manage && <FormButton label="Add record" className="primary" fields={TX} initial={{ occurred_on: ymd() }} onSave={v => s.insert('transactions', tx(v), 'Record added')} />}<ExportButton name="ledger" rows={() => [...season].map(t => ({ date: t.occurred_on, type: t.kind, category: t.category, amount: t.amount, description: t.description, tournament: data.tournaments.find(x => x.id === t.tournament_id)?.name ?? '', fundraiser: data.fundraisers.find(x => x.id === t.fundraiser_id)?.name ?? '' }))} /></div>
          <DataTable caption="Ledger" rows={season} start={[0, -1]} empty="No records this season." columns={[{ label: 'Date', sort: t => t.occurred_on, cell: t => fmtShort(t.occurred_on) }, { label: 'Description', cell: t => t.description }, { label: 'Category', sort: t => t.category, cell: t => t.category }, { label: 'Amount', num: true, sort: t => (t.kind === 'income' ? t.amount : -t.amount), cell: t => `${t.kind === 'income' ? '+' : '−'}${money(t.amount)}` },
            ...(manage ? [{ label: '', cell: (t: typeof season[number]) => <div className="row tight"><FormButton label="Edit" aria={`Edit ${t.description}`} className="quiet" fields={TX} initial={{ ...t, tournament_id: t.tournament_id ?? '', fundraiser_id: t.fundraiser_id ?? '' }} onSave={v => s.update('transactions', t, tx(v), 'Record updated')} /><ConfirmButton label="Delete" aria={`Delete ${t.description}`} yes="Delete record" question={`Delete “${t.description}” (${money(t.amount)})? The audit log keeps a note of it.`} onYes={() => s.remove('transactions', t, 'Record deleted')} /></div> }] : [])]} /></> },
        { id: 'reimb', label: `Reimbursements (${data.reimbursements.filter(r => r.status === 'submitted' || r.status === 'approved').length})`, body: () => <ReimbursementTable rows={[...data.reimbursements].sort((a, b) => b.requested_on.localeCompare(a.requested_on))} /> },
        { id: 'report', label: 'Treasurer report', body: () => <><div className="row"><button className="primary" onClick={async () => { try { await saveFile(`treasurer-report-${ymd()}.txt`, report(), 'text/plain'); s.toast('Report saved'); } catch { s.toast('The download didn’t go through.', true); } }}>Download report</button><button onClick={() => navigator.clipboard.writeText(report()).then(() => s.toast('Report copied'), () => s.toast('Couldn’t copy. Select the text instead.', true))}>Copy</button></div><pre className="report" tabIndex={0}>{report()}</pre></> },
      ]} /></Panel>
    </>
  );
}
