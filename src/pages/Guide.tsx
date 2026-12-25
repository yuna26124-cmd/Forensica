import { Page, Panel } from '../components/ui';
import { GUIDE } from '../data/guide';
import { href } from '../lib/router';

export default function Guide() {
  return <Page title="Guide" intro="What each part does, how to use it, and how it works underneath. No coding knowledge needed.">
    <Panel>{GUIDE.map((g, i) => <details key={g.id} className="doc" open={i === 0}><summary><strong>{g.title}</strong></summary><p>{g.what}</p><h3>Try it</h3><ol>{g.steps.map(x => <li key={x}>{x}</li>)}</ol><h3>How it works</h3><p>{g.how}</p><p><a href={href(g.page)}>Open this page</a></p></details>)}</Panel></Page>;
}
