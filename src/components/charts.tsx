import { useEffect, useRef, useState } from 'react';

/** Horizontal bars. The number is always printed, so color never carries meaning alone. */
export function Bars({ rows, format = String, max }: { rows: { label: string; value: number; note?: string }[]; format?(n: number): string; max?: number }) {
  const top = max ?? Math.max(1, ...rows.map(r => r.value));
  return (
    <ul className="bars">{rows.map(r => (
      <li key={r.label} title={`${r.label}: ${format(r.value)}${r.note ? `, ${r.note}` : ''}`}>
        <span>{r.label}</span><i aria-hidden="true"><b style={{ width: `${Math.max(0, (r.value / top) * 100)}%` }} /></i><strong>{format(r.value)}{r.note && <small>{r.note}</small>}</strong>
      </li>))}</ul>
  );
}

export interface Series { name: string; values: (number | null)[] }

/** Lines over time with a hover readout, keyboard stepping and a table for screen readers. */
export function Lines({ labels, series, format = String, min = 0, max, title, height = 220 }: { labels: string[]; series: Series[]; format?(n: number): string; min?: number; max?: number; title: string; height?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setW(e.contentRect.width));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  const all = series.flatMap(s => s.values).filter(v => v !== null);
  const top = max ?? niceTop(Math.max(1, ...all));
  const pad = { l: 54, r: 14, t: 12, b: 26 };
  const n = labels.length;
  const x = (i: number) => pad.l + (n < 2 ? 0.5 : i / (n - 1)) * Math.max(0, w - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - min) / (top - min || 1)) * (height - pad.t - pad.b);
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(w / 80))));
  const step = (by: number) => setAt(a => Math.min(n - 1, Math.max(0, (a ?? (by > 0 ? -1 : n)) + by)));
  return (
    <figure className="chart">
      {series.length > 1 && <figcaption className="legend">{series.map((s, i) => <span key={s.name}><i className={`key s${i + 1}`} />{s.name}</span>)}</figcaption>}
      <div ref={box} className="plot" style={{ height }} tabIndex={0} role="group" aria-label={`${title}. Use the arrow keys to read each point.`}
        onKeyDown={e => { if (e.key === 'ArrowRight') { step(1); e.preventDefault(); } if (e.key === 'ArrowLeft') { step(-1); e.preventDefault(); } if (e.key === 'Escape') setAt(null); }}
        onPointerMove={e => { const r = e.currentTarget.getBoundingClientRect(); const f = (e.clientX - r.left - pad.l) / Math.max(1, r.width - pad.l - pad.r); setAt(Math.min(n - 1, Math.max(0, Math.round(f * (n - 1))))); }}
        onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}>
        {w > 0 && <svg width={w} height={height} aria-hidden="true">
          {[0, .5, 1].map(f => { const v = min + (top - min) * f; return <g key={f}><line className="grid" x1={pad.l} x2={w - pad.r} y1={y(v)} y2={y(v)} /><text x={pad.l - 8} y={y(v) + 4} textAnchor="end">{format(v)}</text></g>; })}
          {labels.map((l, i) => (i % every === 0 ? <text key={i} x={x(i)} y={height - 6} textAnchor={i === 0 && n > 1 ? 'start' : i === n - 1 && n > 1 ? 'end' : 'middle'}>{l}</text> : null))}
          {at !== null && <line className="cross" x1={x(at)} x2={x(at)} y1={pad.t} y2={height - pad.b} />}
          {series.map((s, si) => <g key={s.name} className={`s${si + 1}`}>
            <path d={path(s.values.map((v, i) => (v === null ? null : [x(i), y(v)])))} />
            {s.values.map((v, i) => (v !== null && (n <= 8 || i === at || i === n - 1) ? <circle key={i} cx={x(i)} cy={y(v)} r={i === at ? 5 : 4} /> : null))}
          </g>)}
        </svg>}
        {at !== null && w > 0 && <div className="tip" role="status" style={{ left: Math.min(Math.max(x(at), 80), w - 80) }}><b>{labels[at]}</b>{series.map((s, i) => <span key={s.name}><i className={`key s${i + 1}`} />{s.name}: {s.values[at] === null ? 'no data' : format(s.values[at]!)}</span>)}</div>}
      </div>
      <details><summary>Show as a table</summary><div className="scroll" tabIndex={0} role="region" aria-label={`${title} table`}><table><thead><tr><th scope="col">Date</th>{series.map(s => <th key={s.name} scope="col" className="num">{s.name}</th>)}</tr></thead><tbody>{labels.map((l, i) => <tr key={i}><td>{l}</td>{series.map(s => <td key={s.name} className="num">{s.values[i] === null ? '' : format(s.values[i]!)}</td>)}</tr>)}</tbody></table></div></details>
    </figure>
  );
}
function niceTop(v: number) { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 4, 5, 10].map(k => k * p).find(k => k >= v) ?? 10 * p; }
function path(points: ([number, number] | null)[]) {
  let d = '', pen = false;
  for (const p of points) { if (!p) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`; pen = true; }
  return d;
}
