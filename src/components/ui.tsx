import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { toCsv } from '../lib/csv';
import { saveFile } from '../lib/download';
import { useStore } from '../lib/store';

export function Page({ title, intro, actions, children }: { title: string; intro?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <>
      <header className="page-head"><div><h1>{title}</h1>{intro && <p>{intro}</p>}</div>{actions && <div className="row">{actions}</div>}</header>
      {children}
    </>
  );
}
export function Panel({ title, action, children, className = '' }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel ${className}`}>
      {(title || action) && <div className="panel-head">{title && <h2>{title}</h2>}{action && <div className="row">{action}</div>}</div>}
      {children}
    </section>
  );
}
export type Tone = 'good' | 'warn' | 'bad' | 'info' | 'plain';
export const Badge = ({ tone = 'plain', children }: { tone?: Tone; children: ReactNode }) => <span className={`badge ${tone}`}>{children}</span>;
export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>;
export function Stat({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return <div className="stat"><dt>{label}</dt><dd>{value}{note && <small>{note}</small>}</dd></div>;
}
export const Stats = ({ children }: { children: ReactNode }) => <dl className="stats">{children}</dl>;
export function Meter({ value, max, label, text }: { value: number; max: number; label: string; text?: string }) {
  const share = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="meter-wrap">
      <div className="meter-label"><span>{label}</span>{text && <span>{text}</span>}</div>
      <div className="meter" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-valuetext={text}><i style={{ width: `${share}%` }} /></div>
    </div>
  );
}

export function Tabs({ tabs, label }: { tabs: { id: string; label: string; body: () => ReactNode }[]; label: string }) {
  const [at, setAt] = useState(tabs[0].id);
  const base = useId();
  const open = tabs.find(t => t.id === at) ?? tabs[0];
  const move = (by: number) => {
    const next = tabs[(tabs.indexOf(open) + by + tabs.length) % tabs.length];
    setAt(next.id); document.getElementById(`${base}${next.id}`)?.focus();
  };
  return (
    <>
      <div className="tabs" role="tablist" aria-label={label}>
        {tabs.map(t => (
          <button key={t.id} id={`${base}${t.id}`} role="tab" aria-selected={t === open} aria-controls={`${base}panel`} tabIndex={t === open ? 0 : -1} onClick={() => setAt(t.id)}
            onKeyDown={e => { if (e.key === 'ArrowRight') move(1); if (e.key === 'ArrowLeft') move(-1); }}>{t.label}</button>
        ))}
      </div>
      <div role="tabpanel" id={`${base}panel`} aria-labelledby={`${base}${open.id}`} className="tabpanel" key={open.id}>{open.body()}</div>
    </>
  );
}

/* ---------- Dialogs and forms ---------- */

/** Open dialogs, newest last. Escape closes only the newest, and the page wakes up when all are closed. */
const layers: object[] = [];
export function Modal({ title, onClose, children, wide }: { title: string; onClose(): void; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const root = document.getElementById('root')!;
    const layer = {};
    layers.push(layer); root.inert = true;
    (box.current?.querySelector<HTMLElement>('input,select,textarea') ?? box.current)?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && layers.at(-1) === layer) { e.stopImmediatePropagation(); close.current(); } };
    addEventListener('keydown', key);
    return () => { layers.splice(layers.indexOf(layer), 1); root.inert = layers.length > 0; removeEventListener('keydown', key); before?.focus(); };
  }, []);
  return createPortal(
    <div className="backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} className={wide ? 'modal wide' : 'modal'} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}>
        <div className="modal-head"><h2 id={id}>{title}</h2><button className="quiet" onClick={onClose}>Close</button></div>
        {children}
      </div>
    </div>, document.body);
}

type Values = Record<string, any>; // eslint-disable-line
export interface Field {
  name: string; label: string;
  type?: 'text' | 'password' | 'textarea' | 'number' | 'date' | 'datetime-local' | 'select' | 'checks' | 'checkbox' | 'range';
  options?: [string, string][]; required?: boolean; min?: number; max?: number; step?: number; maxLength?: number; help?: string; rows?: number;
  show?(v: Values): boolean;
}
export interface FormProps { fields: Field[]; initial?: object; submit?: string; intro?: ReactNode; validate?(v: Values): string | null; onSave(v: Values): Promise<boolean> | boolean }

export function Form({ fields, initial = {}, submit = 'Save', intro, validate, onSave, onDone }: FormProps & { onDone?(): void }) {
  const [v, setV] = useState<Values>(() => ({ ...Object.fromEntries(fields.map(f => [f.name, f.type === 'checks' ? [] : f.type === 'checkbox' ? false : f.type === 'select' ? f.options?.[0]?.[0] ?? '' : ''])), ...initial }));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const base = useId();
  const set = (name: string, value: unknown) => setV(old => ({ ...old, [name]: value }));
  const send = async (e: FormEvent) => {
    e.preventDefault();
    const clean: Values = { ...v };
    for (const f of fields) {
      if (f.type === 'number' || f.type === 'range') clean[f.name] = v[f.name] === '' ? null : Number(v[f.name]);
      if (typeof clean[f.name] === 'string' && f.type !== 'select' && f.type !== 'password') clean[f.name] = clean[f.name].trim();
      if (f.required && (clean[f.name] === '' || clean[f.name] === null) && (!f.show || f.show(v))) { setError(`${f.label} is required.`); return; }
    }
    const problem = validate?.(clean);
    if (problem) { setError(problem); return; }
    setError(''); setSaving(true);
    const ok = await onSave(clean);
    setSaving(false);
    if (ok) onDone?.();
  };
  return (
    <form onSubmit={send} className="form">
      {intro && <p className="muted">{intro}</p>}
      {fields.filter(f => !f.show || f.show(v)).map(f => {
        const id = base + f.name;
        const common = { id, name: f.name, required: f.required, 'aria-describedby': f.help ? `${id}h` : undefined };
        const help = f.help && <small id={`${id}h`}>{f.help}</small>;
        if (f.type === 'checkbox') return <div key={f.name} className="field"><label className="check"><input {...common} type="checkbox" checked={!!v[f.name]} onChange={e => set(f.name, e.target.checked)} />{f.label}</label>{help}</div>;
        if (f.type === 'checks') return (
          <fieldset key={f.name} className="field"><legend>{f.label}</legend>{help}
            <div className="checks">{f.options!.map(([value, text]) => <label key={value} className="check"><input type="checkbox" checked={v[f.name].includes(value)} onChange={e => set(f.name, e.target.checked ? [...v[f.name], value] : v[f.name].filter((x: string) => x !== value))} />{text}</label>)}</div>
          </fieldset>);
        return (
          <div key={f.name} className="field">
            <label htmlFor={id}>{f.label}{f.type === 'range' && `: ${v[f.name]}`}</label>
            {f.type === 'textarea' ? <textarea {...common} rows={f.rows ?? 4} maxLength={f.maxLength ?? 20000} value={v[f.name] ?? ''} onChange={e => set(f.name, e.target.value)} />
              : f.type === 'select' ? <select {...common} value={v[f.name] ?? ''} onChange={e => set(f.name, e.target.value)}>{f.options!.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>
              : <input {...common} type={f.type ?? 'text'} min={f.min} max={f.max} step={f.step ?? (f.type === 'number' ? 'any' : undefined)} maxLength={f.maxLength ?? 200} value={v[f.name] ?? ''} onChange={e => set(f.name, e.target.value)} />}
            {help}
          </div>);
      })}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row end"><button className="primary" disabled={saving}>{saving ? 'Saving…' : submit}</button></div>
    </form>
  );
}

/** A button that opens a form in a dialog. `initial` is read when it opens, so it is always current. */
export function FormButton({ label, title = label, className = '', wide, aria, ...form }: { label: string; title?: string; className?: string; wide?: boolean; aria?: string } & FormProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={className} aria-label={aria} onClick={() => setOpen(true)}>{label}</button>
      {open && <Modal title={title} wide={wide} onClose={() => setOpen(false)}><Form {...form} onDone={() => setOpen(false)} /></Modal>}
    </>
  );
}
export function ConfirmButton({ label, question, yes = label, onYes, className = 'quiet danger', aria }: { label: string; question: string; yes?: string; onYes(): Promise<boolean> | void; className?: string; aria?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={className} aria-label={aria} onClick={() => setOpen(true)}>{label}</button>
      {open && <Modal title={yes} onClose={() => setOpen(false)}><p>{question}</p><div className="row end"><button onClick={() => setOpen(false)}>Cancel</button><button className="primary" onClick={async () => { await onYes(); setOpen(false); }}>{yes}</button></div></Modal>}
    </>
  );
}
export function ExportButton({ name, rows, label = 'Export CSV' }: { name: string; rows: () => Record<string, unknown>[]; label?: string }) {
  const { toast } = useStore();
  return <button onClick={async () => {
    const list = rows();
    if (!list.length) return toast('There’s nothing to export yet.', true);
    try { await saveFile(`${name}.csv`, toCsv(list)); toast(`Saved ${name}.csv`); } catch (e) { toast(e instanceof Error && e.message ? e.message : 'The download was cancelled.', true); }
  }}>{label}</button>;
}

/* ---------- Tables ---------- */

export interface Column<R> { label: string; cell(r: R): ReactNode; sort?(r: R): string | number; num?: boolean }
export function DataTable<R extends { id: string }>({ rows, columns, caption, empty = 'Nothing here yet.', start }: { rows: R[]; columns: Column<R>[]; caption: string; empty?: ReactNode; start?: [number, 1 | -1] }) {
  const [sort, setSort] = useState<[number, 1 | -1] | null>(start ?? null);
  const sorted = useMemo(() => {
    const by = sort && columns[sort[0]]?.sort;
    if (!by) return rows;
    return [...rows].sort((a, b) => { const x = by(a), y = by(b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * sort[1]; });
  }, [rows, sort, columns]);
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <div className="scroll" tabIndex={0} role="region" aria-label={caption}>
      <table>
        <caption className="sr">{caption}</caption>
        <thead><tr>{columns.map((c, i) => (
          <th key={c.label} scope="col" className={c.num ? 'num' : ''} aria-sort={sort?.[0] === i ? (sort[1] === 1 ? 'ascending' : 'descending') : undefined}>
            {c.sort ? <button onClick={() => setSort(s => [i, s?.[0] === i ? (-s[1] as 1 | -1) : 1])}>{c.label}<span aria-hidden="true">{sort?.[0] === i ? (sort[1] === 1 ? ' ↑' : ' ↓') : ''}</span></button> : c.label || <span className="sr">Actions</span>}
          </th>))}</tr></thead>
        <tbody>{sorted.map(r => <tr key={r.id}>{columns.map((c, i) => <td key={c.label} data-l={c.label} className={`${c.num ? 'num' : ''}${i === 0 ? ' first' : ''}`}>{c.cell(r)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
