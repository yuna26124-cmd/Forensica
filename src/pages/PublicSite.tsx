import { useState } from 'react';
import { Form } from '../components/ui';
import type { PublicSite as Site } from '../lib/backend';

/** What visitors see. It only receives approved content, never the member list. */
export default function PublicSite({ data, onInterest, back }: { data: Site; onInterest(v: { first_name: string; grade: number; interests: string[] }): Promise<boolean>; back?: { label: string; href: string } }) {
  const [sent, setSent] = useState(false);
  const { team, site } = data;
  return (
    <div className="public">
      <header><div className="wrap"><strong>{team.name}</strong><nav aria-label="Page"><button onClick={() => jump('events')}>Events</button><button onClick={() => jump('questions')}>Questions</button><button onClick={() => jump('join')}>Join</button>{back && <a href={back.href}>{back.label}</a>}</nav></div></header>
      <main>
        <section className="hero"><div className="wrap"><h1>{site.headline}</h1><p>{site.about}</p><button className="light" onClick={() => jump('join')}>I’m interested</button></div></section>
        {data.achievements.length > 0 && <section className="maroon"><div className="wrap"><h2>What we’ve done lately</h2><ul>{data.achievements.map(a => <li key={a.title}><strong>{a.title}</strong><span>{a.detail}</span></li>)}</ul></div></section>}
        <section id="public-events"><div className="wrap"><h2>Events you can try</h2><dl>{data.events.map(e => <div key={e.name}><dt>{e.name}</dt><dd>{e.description}</dd></div>)}</dl></div></section>
        <section id="public-questions" className="alt"><div className="wrap"><h2>Questions people ask</h2>{site.faqs.map(f => <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}</div></section>
        <section id="public-join"><div className="wrap join"><div><h2>How to join</h2><p>{site.recruiting}</p>{site.contact && <p>{site.contact}</p>}</div>
          {site.form_open && <div className="panel">{sent ? <p role="status"><strong>Thanks!</strong> Come to the next meeting and say hello.</p> : <><h3>Tell us you’re interested</h3>
            <Form submit="Send" fields={[{ name: 'first_name', label: 'First name only', required: true, maxLength: 40 }, { name: 'grade', label: 'Grade', type: 'select', options: ['8', '9', '10', '11', '12'].map(g => [g, g]) }, { name: 'interests', label: 'Events that sound fun', type: 'checks', options: data.events.map(e => [e.name, e.name]) }]}
              onSave={async v => { const ok = await onInterest({ first_name: v.first_name, grade: Number(v.grade), interests: v.interests }); if (ok) setSent(true); return ok; }} />
            <p className="muted">Please don’t add a last name, email or phone number.</p></>}</div>}</div></section>
      </main>
      <footer><div className="wrap">{team.school}, {team.city}, {team.state}</div></footer>
    </div>
  );
}
const jump = (id: string) => document.getElementById(`public-${id}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
