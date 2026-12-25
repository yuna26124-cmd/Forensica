import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const PAGES = ['dashboard', 'calendar', 'members', 'attendance', 'tournaments', 'practice', 'analytics', 'officers', 'finances', 'fundraising', 'site', 'setup', 'guide'];
const as = async (page: Page, text: string) => { const id = await page.locator('#view-as option', { hasText: text }).getAttribute('value'); await page.locator('#view-as').selectOption(id); };
const visit = async (page: Page, to: string, who?: string) => { await page.goto(`/#${to}`); await page.locator('#main h1').waitFor(); if (who) await as(page, who); };
const openTournament = async (page: Page, who: string) => { await visit(page, 'tournaments', who); await page.getByRole('link', { name: 'Larkspur Valley Invitational' }).first().click(); await page.getByRole('heading', { name: 'Larkspur Valley Invitational', level: 1 }).waitFor(); };

for (const scheme of ['light', 'dark'] as const) for (const who of ['Faculty advisor', 'General Member: Caleb']) {
  test(`every page and tab is accessible and fits, ${scheme}, ${who} @every`, async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await visit(page, 'dashboard', who);
    const inspect = async (name: string) => {
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect.soft(extra, `${name} scrolls sideways`).toBeLessThanOrEqual(0);
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect.soft(violations.flatMap(v => v.nodes.map(n => `${name}: ${v.id} ${n.target} ${n.failureSummary?.slice(0, 220)}`))).toEqual([]);
    };
    for (const p of PAGES) {
      await page.goto(`/#${p}`); await page.waitForTimeout(80); await inspect(p);
      const tabs = page.getByRole('tab');
      for (let i = 1; i < await tabs.count(); i++) { await tabs.nth(i).click(); await inspect(`${p} tab ${i}`); }
    }
    await page.goto('/#members'); await page.getByRole('link', { name: 'Caleb Oyelaran' }).click(); await page.getByRole('heading', { name: 'Caleb Oyelaran', level: 1 }).waitFor(); await inspect('profile');
    await page.goto('/#tournaments'); await page.getByRole('link', { name: 'Larkspur Valley Invitational' }).first().click(); await page.getByRole('tab', { name: 'Events and patterns' }).waitFor();
    const tabs = page.getByRole('tab'); for (let i = 0; i < await tabs.count(); i++) { await tabs.nth(i).click(); await inspect(`tournament tab ${i}`); }
    await page.goto('/#public-cedar-hollow'); await page.getByRole('heading', { name: 'How to join' }).waitFor(); await inspect('public site');
    expect(errors).toEqual([]);
  });
}

test('a member sees fewer pages, and typing the address does not get around it', async ({ page }) => {
  await visit(page, 'finances', 'Treasurer'); await expect(page.getByText('Balance on hand').first()).toBeVisible();
  await as(page, 'General Member: Caleb'); await expect(page.getByText('Balance on hand')).toHaveCount(0); await expect(page.getByRole('link', { name: 'Officer desk' })).toHaveCount(0);
  await page.goto('/#officers'); await expect(page.getByText('This page is for officers')).toBeVisible();
});

test('sign up, confirm, and catch a clash', async ({ page }) => {
  await openTournament(page, 'General Member: Rafael');
  await page.getByRole('button', { name: 'Sign up' }).click();
  await page.getByRole('dialog').getByLabel('Event').selectOption({ label: 'Impromptu Speaking (Pattern A)' });
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Request sent to the coordinator')).toBeVisible();
  await as(page, 'Tournament Coordinator');
  await page.getByRole('button', { name: 'Confirm Rafael Quintero, Impromptu Speaking' }).click(); await expect(page.getByText('Entry confirmed')).toBeVisible();
  await page.getByRole('button', { name: 'Confirm Jada Whitlock, Original Oratory' }).click(); await expect(page.getByText(/already confirmed for another event in Pattern A/)).toBeVisible();
});

test('a new tournament needs faculty approval before sign-ups', async ({ page }) => {
  await visit(page, 'tournaments', 'Tournament Coordinator'); await page.getByRole('button', { name: 'Add tournament' }).click();
  const d = page.getByRole('dialog'); await d.getByLabel('Tournament name').fill('Test Open'); await d.getByLabel('Location').fill('Somewhere');
  for (const l of ['First day', 'Last day', 'Team sign-up deadline']) await d.getByLabel(l).fill('2099-04-10');
  await expect(d.getByLabel('Fee per entry ($)')).toHaveValue('15');
  await d.getByRole('button', { name: 'Save' }).click(); await page.getByRole('heading', { name: 'Test Open', level: 1 }).waitFor();
  await expect(page.getByRole('button', { name: 'Change status' })).toHaveCount(0);
  await as(page, 'Faculty advisor'); await page.getByRole('button', { name: 'Approve tournament' }).click(); await expect(page.getByRole('button', { name: 'Change status' })).toBeVisible();
});

test('QR check-in marks a student present', async ({ page }) => {
  await visit(page, 'attendance', 'Secretary'); await page.getByRole('tab', { name: 'QR check-in' }).click(); await page.getByRole('button', { name: 'Open check-in' }).click();
  const code = await page.locator('.code.big').innerText(); await expect(page.locator('.qr svg')).toBeVisible();
  await as(page, 'General Member: Caleb'); await page.goto(`/#attendance-${code}`); await expect(page.getByLabel('Code on the screen')).toHaveValue(code);
  await page.getByRole('button', { name: 'I’m here' }).click(); await expect(page.getByText('Checked in: Team meeting')).toBeVisible();
});

test('a dues payment reaches the ledger, and stays after a reload', async ({ page }) => {
  await visit(page, 'finances', 'Treasurer'); const balance = page.locator('.stat', { hasText: 'Balance on hand' }).locator('dd'); const before = await balance.innerText();
  await page.getByRole('tab', { name: 'Dues' }).click(); await page.getByRole('button', { name: /^Record payment for/ }).first().click(); await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Payment recorded')).toBeVisible(); await expect(balance).not.toHaveText(before); const after = await balance.innerText();
  await page.reload(); await expect(balance).toHaveText(after);
});

test('CSV files go out and come back in', async ({ page }) => {
  await visit(page, 'members', 'Secretary'); const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export CSV' }).click()]); expect(file.suggestedFilename()).toBe('members.csv');
  await page.getByRole('button', { name: 'Import CSV' }).click(); await page.getByLabel('Or paste rows').fill('name,graduation_year,experience,events\nTess One,2030,new,Poetry; PF\nBad Row,abc,new,Juggling');
  await expect(page.getByText('unknown event: juggling')).toBeVisible(); await page.getByRole('button', { name: 'Import 1 ready row' }).click(); await expect(page.getByRole('link', { name: 'Tess One' })).toBeVisible(); await expect(page.getByText('Bad Row')).toHaveCount(0);
});

test('the timer counts down and pauses', async ({ page }) => {
  await visit(page, 'practice'); await page.getByRole('tab', { name: 'Speech timer' }).click(); await page.locator('#timer-event').selectOption({ label: 'Lincoln-Douglas Debate' });
  const time = page.locator('.time'); await expect(time).toHaveText('6:00'); await page.locator('.timer').getByRole('button', { name: 'Start' }).click(); await expect(time).toHaveText('5:58', { timeout: 4000 });
  await page.locator('.timer').getByRole('button', { name: 'Pause' }).click(); const held = await time.innerText(); await page.waitForTimeout(1300); await expect(time).toHaveText(held);
});

test('a visitor’s interest reaches the officers, and dialogs close with Escape', async ({ page }) => {
  await visit(page, 'dashboard'); await page.goto('/#public-cedar-hollow'); await page.getByLabel('First name only').fill('Jordan'); await page.getByRole('button', { name: 'Send' }).click(); await expect(page.getByText('Thanks!')).toBeVisible();
  await visit(page, 'site', 'Faculty advisor'); await expect(page.getByText('Jordan')).toBeVisible();
  await page.getByRole('button', { name: 'Edit text' }).click(); await expect(page.getByRole('dialog')).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0);
});
