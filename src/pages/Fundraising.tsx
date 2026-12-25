import { Badge, ConfirmButton, Empty, FormButton, Meter, Page, Panel, type Field } from '../components/ui';
import { useStore } from '../lib/store';
import { fmtDay, money, sentence } from '../lib/util';

const FIELDS: Field[] = [{ name: 'name', label: 'Name', required: true }, { name: 'goal', label: 'Goal ($)', type: 'number', min: 1, step: 1, required: true }, { name: 'starts_on', label: 'Date', type: 'date', required: true }, { name: 'notes', label: 'Plan', type: 'textarea' }];
export default function Fundraising() {
  const s = useStore();
  const { data, can } = s;
  const manage = can('fundraising.manage');
  const order = { active: 0, idea: 1, done: 2 };
  const list = [...data.fundraisers].sort((a, b) => order[a.status] - order[b.status] || b.starts_on.localeCompare(a.starts_on));
  return (
    <Page title="Fundraising" intro="Every fundraiser needs faculty approval before it’s announced. Totals come from the treasurer’s records."
      actions={manage && <FormButton label="Propose a fundraiser" className="primary" fields={FIELDS} onSave={v => s.insert('fundraisers', { name: v.name, goal: v.goal, starts_on: v.starts_on, notes: v.notes, raised: 0, status: 'idea', approved: false }, 'Idea saved. The advisor can approve it now.')} />}>
      {!list.length && <Panel><Empty>No fundraisers yet.</Empty></Panel>}
      <div className="grid two">{list.map(f => (
        <Panel key={f.id} title={f.name} action={<><Badge tone={f.status === 'active' ? 'good' : 'plain'}>{sentence(f.status)}</Badge><Badge tone={f.approved ? 'good' : 'warn'}>{f.approved ? 'Approved' : 'Needs approval'}</Badge></>}>
          <Meter label={fmtDay(f.starts_on)} value={f.raised} max={f.goal} text={`${money(f.raised)} of ${money(f.goal)}`} />
          {f.notes && <p>{f.notes}</p>}
          <div className="row">
            {can('approve') && !f.approved && <button className="primary" onClick={() => s.update('fundraisers', f, { approved: true }, 'Fundraiser approved')}>Approve</button>}
            {manage && f.approved && f.status !== 'active' && <button onClick={() => s.update('fundraisers', f, { status: 'active' }, 'Fundraiser is active')}>{f.status === 'done' ? 'Reopen' : 'Start'}</button>}
            {manage && f.status === 'active' && <button onClick={() => s.update('fundraisers', f, { status: 'done' }, 'Fundraiser finished')}>Finish</button>}
            {manage && <FormButton label="Edit" aria={`Edit ${f.name}`} fields={FIELDS} initial={f} onSave={v => s.update('fundraisers', f, { name: v.name, goal: v.goal, starts_on: v.starts_on, notes: v.notes }, 'Fundraiser updated')} />}
            {manage && f.raised === 0 && <ConfirmButton label="Delete" aria={`Delete ${f.name}`} yes="Delete fundraiser" question={`Delete ${f.name}?`} onYes={() => s.remove('fundraisers', f, 'Fundraiser deleted')} />}
          </div>
        </Panel>))}</div>
    </Page>
  );
}
