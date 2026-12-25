import type { Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { roleCan, ROLES, type Capability } from './lib/access';
import { DemoBackend, fetchPublicSite, NoTeamError, submitInterestLive, SupabaseBackend, type PublicSite as PublicData } from './lib/backend';
import { href, useRoute } from './lib/router';
import { StoreProvider, useStore } from './lib/store';
import { supabase } from './lib/supabase';
import Analytics from './pages/Analytics';
import Attendance from './pages/Attendance';
import Calendar from './pages/Calendar';
import Dashboard from './pages/Dashboard';
import Finances from './pages/Finances';
import Fundraising from './pages/Fundraising';
import Guide from './pages/Guide';
import Members from './pages/Members';
import Officers from './pages/Officers';
import Practice from './pages/Practice';
import PublicSite from './pages/PublicSite';
import Setup from './pages/Setup';
import { Claim, NewPassword, SignIn } from './pages/SignIn';
import SiteEditor from './pages/SiteEditor';
import Tournaments from './pages/Tournaments';

const NAV: [string, [string, string, Capability?][]][] = [
  ['Team', [['dashboard', 'Dashboard'], ['calendar', 'Calendar'], ['members', 'Members'], ['attendance', 'Attendance']]],
  ['Compete', [['tournaments', 'Tournaments'], ['practice', 'Practice'], ['analytics', 'Analytics']]],
  ['Run the team', [['officers', 'Officer desk', 'officers.view'], ['finances', 'Finances'], ['fundraising', 'Fundraising'], ['site', 'Public website', 'officers.view']]],
  ['More', [['setup', 'Team setup'], ['guide', 'Guide']]],
];

function Current() {
  const { page, id } = useRoute();
  const { can } = useStore();
  const known = NAV.flatMap(([, list]) => list).find(([p]) => p === page);
  if (known?.[2] && !can(known[2])) return <section className="panel"><h1>This page is for officers</h1><p>Your role can’t open it. <a href={href('dashboard')}>Go to the dashboard</a></p></section>;
  switch (page) {
    case 'calendar': return <Calendar />;
    case 'members': return <Members id={id} />;
    case 'attendance': return <Attendance id={id} />;
    case 'tournaments': return <Tournaments id={id} />;
    case 'practice': return <Practice />;
    case 'analytics': return <Analytics />;
    case 'officers': return <Officers />;
    case 'finances': return <Finances />;
    case 'fundraising': return <Fundraising />;
    case 'site': return <SiteEditor />;
    case 'setup': return <Setup />;
    case 'guide': return <Guide />;
    default: return <Dashboard />;
  }
}

function ThemeButton() {
  const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
  const [dark, setDark] = useState(isDark);
  const flip = () => { const next = isDark() ? 'light' : 'dark'; document.documentElement.dataset.theme = next; try { localStorage.setItem('forensica-theme', next); } catch { /* fine */ } setDark(next === 'dark'); };
  return <button className="ghost" onClick={flip}>{dark ? 'Light mode' : 'Dark mode'}</button>;
}

function Shell() {
  const s = useStore();
  const { page, id } = useRoute();
  const [menu, setMenu] = useState(false);
  useEffect(() => { setMenu(false); scrollTo(0, 0); document.getElementById('main')?.focus({ preventScroll: true }); }, [page, id]);
  const demo = s.backend instanceof DemoBackend ? s.backend : null;
  if (page === 'public') {
    const data = demo?.publicSite();
    return data ? <PublicSite data={data} back={{ label: 'Back to team site', href: href('site') }} onInterest={v => s.run(() => s.backend.submitInterest(s.team.slug, v))} /> : demo ? <main className="signin"><div className="panel"><h1>This page isn’t published</h1><a href={href('site')}>Back to team site</a></div></main> : null;
  }
  return (
    <div className="shell">
      <a className="skip" href="#main" onClick={e => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
      <header className="topbar">
        <button className="menu ghost" aria-expanded={menu} aria-controls="sidebar" onClick={() => setMenu(m => !m)}>{menu ? 'Close menu' : 'Menu'}</button>
        <a className="brand" href={href('dashboard')}>Forensica</a>
        {demo ? <label className="viewing"><span>Viewing as</span><select id="view-as" aria-label="Viewing as" value={s.me.id} onChange={e => s.switchTo(e.target.value)}>{demo.all.data.members.filter(m => m.status !== 'alumni').map(m => <option key={m.id} value={m.id}>{ROLES[m.role]}: {m.name}</option>)}</select></label> : <span className="viewing">{s.me.name}, {ROLES[s.me.role]}</span>}
      </header>
      <nav id="sidebar" className={menu ? 'sidebar open' : 'sidebar'} aria-label="Main">
        {NAV.map(([group, list]) => { const items = list.filter(([, , cap]) => !cap || roleCan(s.me.role, cap)); return items.length > 0 && <div key={group}><h2>{group}</h2>{items.map(([p, label]) => <a key={p} href={href(p)} aria-current={page === p ? 'page' : undefined}>{label}</a>)}</div>; })}
        <div className="side-foot"><ThemeButton />{demo ? <button className="ghost" onClick={s.resetDemo}>Reset demo</button> : <button className="ghost" onClick={() => supabase!.auth.signOut()}>Sign out</button>}</div>
      </nav>
      <main id="main" tabIndex={-1}>
        {demo && <p className="demo">Demo with a made-up school and made-up people. Changes stay in this browser.</p>}
        {!demo && !s.team.school_approval_on && <p className="demo">School approval hasn’t been recorded yet. Use fictional names only.</p>}
        <Current />
      </main>
    </div>
  );
}

/** The public page in a live copy. It loads without signing in. */
function LivePublic({ slug }: { slug: string }) {
  const [data, setData] = useState<PublicData | null | undefined>();
  const [error, setError] = useState('');
  useEffect(() => { fetchPublicSite(slug).then(setData, e => setError(e.message)); }, [slug]);
  if (error || data === null) return <main className="signin"><div className="panel"><h1>Page not found</h1><p>{error || 'This team hasn’t published a page.'}</p></div></main>;
  if (!data) return <p className="loading" role="status">Loading…</p>;
  return <PublicSite data={data} onInterest={async v => { try { await submitInterestLive(slug, v); return true; } catch { return false; } }} />;
}

function Live() {
  const { page, id } = useRoute();
  const [session, setSession] = useState<Session | null | undefined>();
  const [recovery, setRecovery] = useState(false);
  const [problem, setProblem] = useState<Error | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    void supabase!.auth.getSession().then(r => setSession(r.data.session));
    const { data } = supabase!.auth.onAuthStateChange((event, next) => { if (event === 'PASSWORD_RECOVERY') setRecovery(true); setSession(next); });
    return () => data.subscription.unsubscribe();
  }, []);
  const user = session?.user.id;
  // Keyed to the person, not the session, so the hourly token refresh doesn't reload the page.
  const backend = useMemo(() => (session ? new SupabaseBackend(session) : null), [user, tries]); // eslint-disable-line
  const onError = useCallback((e: Error) => setProblem(e), []);
  if (page === 'public') return <LivePublic slug={id} />;
  if (session === undefined) return <p className="loading" role="status">Loading…</p>;
  if (!session || !backend) return <SignIn />;
  if (recovery) return <NewPassword onDone={() => setRecovery(false)} />;
  const again = () => { setProblem(null); setTries(n => n + 1); };
  if (problem instanceof NoTeamError) return <Claim onDone={again} />;
  if (problem) return <main className="signin"><div className="panel"><h1>Couldn’t load your team</h1><p>{problem.message}</p><button className="primary" onClick={again}>Try again</button></div></main>;
  return <StoreProvider key={`${user}${tries}`} backend={backend} onError={onError}><Shell /></StoreProvider>;
}

const demo = supabase ? null : new DemoBackend();
export default function App() {
  return demo ? <StoreProvider backend={demo} onError={e => console.error(e)}><Shell /></StoreProvider> : <Live />;
}
