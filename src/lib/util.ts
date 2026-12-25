export const DAY = 86_400_000;

/** Today (or any Date) as YYYY-MM-DD in the viewer's own time zone. */
export function ymd(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/** Reads YYYY-MM-DD as a local date. (new Date('2027-01-05') would shift by time zone.) */
export function parseDay(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());
export const daysUntil = (day: string) => Math.round((parseDay(day).getTime() - parseDay(ymd()).getTime()) / DAY);

export const fmtDay = (s: string, year = false) => parseDay(s).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}) });
export const fmtShort = (s: string) => parseDay(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export const fmtRange = (a: string, b: string) => (a === b ? fmtDay(a) : `${fmtDay(a)} to ${fmtDay(b)}`);
export function relative(day: string): string {
  const n = daysUntil(day);
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n > 0 ? `in ${n} days` : `${-n} days ago`;
}

export const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: Number.isInteger(n) ? 0 : 2 });
export const pct = (n: number | null) => (n === null ? 'No data' : `${Math.round(n * 100)}%`);
export const sum = (list: number[]) => Math.round(list.reduce((a, b) => a + b, 0) * 100) / 100;
export const mean = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const ordinal = (n: number) => {
  const tail = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${tail}`;
};
export const clock = (seconds: number) => {
  const s = Math.abs(Math.ceil(seconds));
  return `${seconds < 0 ? '+' : ''}${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
export const sentence = (s: string) => { const t = s.replace(/_/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };

/** School years end in May, so a class of 2028 student is a junior from August 2026. */
export function gradeOf(gradYear: number | null, now = new Date()): number | null {
  if (gradYear === null) return null;
  const schoolYearEnd = now.getFullYear() + (now.getMonth() >= 6 ? 1 : 0);
  return 12 - (gradYear - schoolYearEnd);
}
export const gradeLabel = (gradYear: number | null) => {
  const g = gradeOf(gradYear);
  return g === null ? 'Staff' : g > 12 ? 'Graduated' : `Grade ${g}`;
};

export const newId = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16));

/** Letters that can't be mistaken for each other (no O/0, I/1). */
export function shortCode(length = 6): string {
  const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let out = '';
  while (out.length < length) {
    const n = crypto.getRandomValues(new Uint8Array(1))[0];
    if (n < 248) out += letters[n % 31];
  }
  return out;
}
export function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
