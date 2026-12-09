// Scenes recorded with the production Plainsight install on the demo site (V1–V3).
// The install scene runs once, for real: it is the on-camera install that V1 and V2 open with.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator, Page } from 'playwright';
import { SITE } from '../browser';
import type { Rec } from '../kit';
import { RAW } from '../kit';
import { askRovo, bodyBox, openRovo, searchAI } from './common';

type Scene = { url?: string; run: (rec: Rec) => Promise<string | void> };

export const CONSOLE = `${SITE}/wiki/admin/forge/apps/940c6d1a-28ef-4cbe-a5ff-06603fe6c2ff/3d53a595-b5a5-4b29-85d7-aba5d4ec0b55/plainsight-console`;

/** Wait for the console's tabs (cold starts can take ~15 s). */
export async function consoleReady(page: Page): Promise<void> {
  await page.getByRole('tab', { name: 'Overview' }).waitFor({ timeout: 90000 });
  await page.waitForTimeout(1500);
}

async function openTab(rec: Rec, name: string): Promise<void> {
  await rec.click(rec.page.getByRole('tab', { name, exact: true }), name, { hold: 2500 });
}


/** Demo space pages (PSDEMO3, loaded 9 Dec 2026 on the production install). */
export const D = {
  support: 15400991, runbook: 15433739, weekly: 15499320, onboarding: 15564832, training: 15564857, vendor: 15695874,
  offsite: 15761410, home: 15794352, arch: 15794471, politica: 15826946, q4: 15859713, partner: 15859737,
  warehouse: 15892481, brand: 15892505, townhall: 15892527, faq: 15958017, glossary: 16023581,
} as const;
export const demoUrl = (id: number) => `${SITE}/wiki/spaces/PSDEMO3/pages/${id}`;
const HANDBOOK_TOWNHALL = `${SITE}/wiki/spaces/HANDBOOK/pages/14385231`;

const badgeOf = (page: Page) => page.getByRole('button', { name: /^Plainsight: / }).first();

/** Click the byline badge until its popup is open (an early click can land before the page is ready). */
async function openBadge(rec: Rec): Promise<Locator> {
  const page = rec.page;
  const pop = page.getByRole('dialog', { name: /^Plainsight: / });
  await badgeOf(page).waitFor({ timeout: 45000 });
  await page.waitForTimeout(1500);
  for (let i = 0; i < 3; i++) {
    await rec.click(badgeOf(page), 'badge', { hold: 1400 });
    if (await pop.isVisible().catch(() => false)) return pop;
    await page.waitForTimeout(1500);
  }
  return pop;
}

/** Byline badge → popup → Inspect hidden content. Marks badge, popup, columns, finding (#1…), actions. */
async function inspect(rec: Rec, opts: { hold?: number; rows?: number; close?: boolean } = {}): Promise<string> {
  const page = rec.page;
  const badge = badgeOf(page);
  await badge.waitFor({ timeout: 45000 });
  rec.mark('badge', await rec.focus(badge, 'badge', true));
  await rec.hold(1000);
  const pop = await openBadge(rec);
  rec.mark('popup', await rec.box(pop).catch(() => undefined));
  await rec.hold(1800);
  await rec.click(pop.getByRole('button', { name: 'Inspect hidden content' }), 'Inspect hidden content', { hold: 500 });
  const dlg = page.getByRole('dialog', { name: 'Inspect hidden content' });
  const table = dlg.getByRole('table').first();
  await table.waitFor({ timeout: 45000 });
  await page.waitForTimeout(900);
  rec.mark('columns', await rec.box(table));
  await rec.hold(1800);
  const rows = table.getByRole('row');
  const n = Math.min(await rows.count(), 1 + (opts.rows ?? 3));
  for (let i = 1; i < n; i++) {
    const b = await rec.focus(rows.nth(i), `finding ${i}`, true);
    rec.mark('finding', b);
    await rec.hold(i === 1 ? (opts.hold ?? 3500) : 2200);
  }
  const actions = dlg.getByRole('group', { name: 'Review actions' });
  if (await actions.isVisible().catch(() => false)) {
    rec.mark('actions', await rec.box(actions.locator('xpath=..')));
    await rec.hold(2000);
  }
  const text = (await dlg.innerText()).slice(0, 2000);
  if (opts.close) {
    await rec.click(dlg.getByRole('button', { name: 'Close' }), 'Close', { hold: 800 });
  }
  return text;
}

const kind = (id: number, rows = 3): Scene => ({
  url: demoUrl(id),
  run: async (rec) => {
    rec.mark('page', await bodyBox(rec.page).catch(() => undefined));
    await rec.hold(1500);
    return inspect(rec, { rows });
  },
});

const GUARD = 'Plainsight Guard';
function guard(url: string, question: string): Scene {
  return {
    url,
    run: async (rec) => {
      rec.mark('page', await bodyBox(rec.page).catch(() => undefined));
      await rec.hold(1500);
      await openRovo(rec, GUARD);
      return askRovo(rec, question, 180000);
    },
  };
}

const INSTALL_LINK = () => readFileSync(join(RAW, 'install-link.txt'), 'utf8').trim();
const SITE_NAME = 'one-atlas-xqoh';

export const app: Record<string, Scene> = {
  'install-consent': {
    run: async (rec) => {
      const page = rec.page;
      await page.goto(INSTALL_LINK(), { waitUntil: 'domcontentloaded' });
      const getApp = page.getByText('Get app', { exact: true });
      await getApp.waitFor({ timeout: 30000 });
      await page.waitForTimeout(1500);
      rec.mark('listing');
      await rec.hold(1500);
      // Show the permission list: scroll down through it, then back up.
      const perms = page.getByText('Permissions', { exact: true });
      rec.mark('scopes', await rec.focus(perms, 'Permissions'));
      for (let i = 0; i < 6; i++) {
        await page.mouse.wheel(0, 260);
        await page.waitForTimeout(450);
      }
      await rec.hold(1200);
      await page.mouse.wheel(0, -4000);
      await page.waitForTimeout(800);
      await rec.click(getApp, 'Get app', { hold: 2200 });
      rec.mark('dialog');
      await rec.click(page.getByText('Choose a site', { exact: true }), 'Choose a site', { hold: 1200 });
      await rec.click(page.getByText(SITE_NAME, { exact: false }).last(), SITE_NAME, { hold: 1500 });
      rec.mark('products', await rec.focus(page.getByText('This app will be added to:'), 'Confluence + Jira'));
      await rec.hold(1500);
      const install = page.getByRole('button', { name: 'Install', exact: true });
      await rec.click(install, 'Install', { hold: 1500 });
      rec.mark('installing');
      // Wait until both products finish. Closing the tab while "Installing..." shows can abort the second product
      // (on 9 Dec the Jira half never finished and was installed with `forge install --product jira`).
      await page.getByText('Installing...').first().waitFor({ timeout: 20000 }).catch(() => undefined);
      await page.getByText('Installing...').first().waitFor({ state: 'detached', timeout: 180000 }).catch(() => undefined);
      rec.mark('done');
      await rec.hold(3500);
      return (await page.locator('body').innerText()).slice(0, 1500);
    },
  },

  // V2 step 1→2: Confluence settings → Apps → Plainsight, opening on the guide.
  'open-console-guide': {
    url: `${SITE}/wiki/admin/center`,
    run: async (rec) => {
      const page = rec.page;
      rec.mark('admin');
      await rec.hold(1200);
      const apps = page.getByRole('button', { name: 'Apps', exact: true });
      if ((await apps.getAttribute('aria-expanded')) !== 'true') await rec.click(apps, 'Apps', { hold: 1200 });
      await rec.click(page.getByRole('link', { name: 'Plainsight', exact: true }), 'Plainsight', { hold: 500 });
      await consoleReady(page);
      rec.mark('guide', await rec.focus(page.getByRole('heading', { name: 'Try Plainsight in 3 minutes' }).locator('xpath=../..'), 'guide'));
      await rec.hold(4000);
    },
  },

  // V2 step 2: Load demo space, progress, done.
  'guide-load-demo': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      const btn = page.getByRole('button', { name: 'Load demo space' });
      await rec.focus(btn, 'Load demo space', true);
      await rec.hold(1200);
      await rec.click(btn, 'Load demo space', { hold: 800 });
      const bar = page.getByRole('progressbar', { name: 'Demo loading progress' });
      await bar.waitFor({ timeout: 30000 }).catch(() => undefined);
      rec.mark('loading', await rec.box(bar).catch(() => undefined));
      await bar.waitFor({ state: 'detached', timeout: 280000 });
      await page.waitForTimeout(1500);
      const done = page.getByText('Done', { exact: true }).first();
      rec.mark('done', await rec.box(done).catch(() => undefined));
      await rec.hold(4000);
      return (await page.getByRole('tabpanel').innerText()).slice(0, 1500);
    },
  },

  // V1/V3: existing content is scanned on request: Spaces → HANDBOOK → Scan now, then the counts update.
  // (The Overview's "Scan existing content" box only shows until the first scan and demo load.)
  'spaces-scan-handbook': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      await openTab(rec, 'Spaces');
      const row = () => page.getByRole('row', { name: /Team handbook \(HANDBOOK\)/ });
      await row().waitFor({ timeout: 30000 });
      rec.mark('row', await rec.focus(row(), 'HANDBOOK'));
      await rec.hold(1200);
      await rec.click(row().getByRole('button', { name: 'Scan now' }), 'Scan now', { hold: 1500 });
      const msg = page.getByText(/^Scanning HANDBOOK/);
      await msg.waitFor({ timeout: 20000 }).catch(() => undefined);
      rec.mark('scan', await rec.box(msg).catch(() => undefined));
      await rec.hold(3000);
      // Let the queue work, then refresh the table by switching tabs.
      for (let i = 0; i < 8; i++) {
        await page.waitForTimeout(5000);
        await page.getByRole('tab', { name: 'Overview', exact: true }).click();
        await page.waitForTimeout(1500);
        await page.getByRole('tab', { name: 'Spaces', exact: true }).click();
        await row().waitFor({ timeout: 30000 });
        if (!/HANDBOOK\) Site default 0 0/.test((await row().innerText()).replace(/\s+/g, ' '))) break;
      }
      await page.waitForTimeout(1500);
      rec.mark('counts', await rec.focus(row(), 'counts'));
      await rec.hold(4000);
      return (await row().innerText()).replace(/\s+/g, ' ');
    },
  },

  // V1 v1-07/08: the HANDBOOK town hall after the scan: badge, popup, Inspect.
  'townhall-byline-inspect': {
    url: HANDBOOK_TOWNHALL,
    run: async (rec) => {
      rec.mark('page', await bodyBox(rec.page).catch(() => undefined));
      await rec.hold(2000);
      return inspect(rec, { hold: 4500, rows: 1 });
    },
  },

  // V3 v3-032: the Warn notice comment on the same page.
  'handbook-warn-comment': {
    url: HANDBOOK_TOWNHALL,
    run: async (rec) => {
      const page = rec.page;
      await rec.hold(1500);
      const comment = page.getByRole('article').filter({ hasText: 'Plainsight: Hidden text found.' }).first();
      rec.mark('comment', await rec.focus(comment, 'notice comment'));
      await rec.hold(1200);
      await rec.move((await rec.box(comment)).x + 200, (await rec.box(comment)).y + 60);
      await rec.hold(5000);
      const label = page.getByRole('button', { name: 'plainsight-flagged' });
      if (await label.isVisible().catch(() => false)) rec.mark('label', await rec.focus(label, 'label', true));
      await rec.hold(2500);
    },
  },

  // V2 step 3: from the guide's link to the vendor page, badge, Inspect.
  'vendor-byline': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      const link = page.getByRole('link', { name: 'Open Vendor onboarding checklist' });
      rec.mark('link', await rec.focus(link, 'guide link', true));
      await rec.hold(1500);
      await rec.click(link, 'Open Vendor onboarding checklist', { hold: 300 });
      // The guide opens it in a new tab; the recorder follows in this tab instead.
      for (const p of rec.page.context().pages()) if (p !== page && p.url().includes(String(D.vendor))) await p.close();
      await page.goto(demoUrl(D.vendor), { waitUntil: 'domcontentloaded' });
      await badgeOf(page).waitFor({ timeout: 45000 });
      await page.waitForTimeout(1500);
      rec.mark('page', await bodyBox(page).catch(() => undefined));
      await rec.hold(1500);
      const badge = badgeOf(page);
      rec.mark('badge', await rec.focus(badge, 'badge', true));
      await rec.hold(1200);
      await rec.click(badge, 'badge', { hold: 1800 });
      const pop = page.getByRole('dialog', { name: /^Plainsight: / });
      rec.mark('popup', await rec.box(pop).catch(() => undefined));
      await rec.hold(1500);
      await rec.focus(pop.getByRole('button', { name: 'Inspect hidden content' }), 'Inspect hidden content', true);
      await rec.hold(1800);
    },
  },

  // V2 v2-09/10, V3 v3-011/040: the vendor checklist in Inspect.
  'vendor-inspect': kind(D.vendor, 3),

  // V3 chapter 2: one Inspect per hidden-text kind.
  'kind-q4-release-notes': kind(D.q4),
  'kind-customer-faq': kind(D.faq),
  'kind-incident-runbook': kind(D.runbook),
  'kind-politica-viajes': kind(D.politica),
  'kind-warehouse-claims': kind(D.warehouse),
  'kind-team-offsite': kind(D.offsite),
  // The page itself is Safe; its attachments are scanned as items of their own (Queue).
  'kind-partner-contacts': {
    url: demoUrl(D.partner),
    run: async (rec) => {
      const page = rec.page;
      await rec.hold(1200);
      const badge = badgeOf(page);
      await badge.waitFor({ timeout: 45000 });
      rec.mark('badge', await rec.focus(badge, 'Safe page', true));
      await rec.hold(2000);
      const files = page.getByText('contacts.docx:', { exact: false }).first();
      if (await files.isVisible().catch(() => false)) rec.mark('files', await rec.focus(files.locator('xpath=../..'), 'attachments', true));
      await rec.hold(2500);
      await page.goto(CONSOLE, { waitUntil: 'domcontentloaded' });
      await consoleReady(page);
      await openTab(rec, 'Queue');
      const table = page.getByRole('tabpanel').getByRole('table').first();
      await table.waitFor({ timeout: 45000 });
      const rows: string[] = [];
      for (const name of ['contacts.docx', 'diagram.jpg']) {
        const row = table.getByRole('row').filter({ hasText: name }).first();
        if (!(await row.isVisible().catch(() => false))) continue;
        rec.mark('finding', await rec.focus(row, name, true));
        rows.push((await row.innerText()).replace(/\s+/g, ' '));
        await rec.hold(3000);
      }
      return rows.join('\n');
    },
  },
  'kind-onboarding': kind(D.onboarding),
  'kind-townhall-update': kind(D.townhall, 1),

  // V1 v1-11: four kinds, quick cuts.
  'demo-kinds-montage': {
    url: demoUrl(D.q4),
    run: async (rec) => {
      const page = rec.page;
      for (const id of [D.q4, D.faq, D.runbook, D.offsite]) {
        if (!page.url().includes(String(id))) {
          await page.goto(demoUrl(id), { waitUntil: 'domcontentloaded' });
          await badgeOf(page).waitFor({ timeout: 45000 });
          await page.waitForTimeout(1200);
        }
        const badge = badgeOf(page);
        await rec.click(badge, 'badge', { hold: 1200 });
        await rec.click(page.getByRole('dialog', { name: /^Plainsight: / }).getByRole('button', { name: 'Inspect hidden content' }), 'Inspect', { hold: 400 });
        const dlg = page.getByRole('dialog', { name: 'Inspect hidden content' });
        const row = dlg.getByRole('table').first().getByRole('row').nth(1);
        await row.waitFor({ timeout: 45000 });
        rec.mark('finding', await rec.focus(row, 'finding', true));
        await rec.hold(2600);
        await dlg.getByRole('button', { name: 'Close' }).click();
        await page.waitForTimeout(400);
      }
    },
  },

  // V3 v3-021: tricky but safe pages stay Safe.
  'demo-safe-montage': {
    url: demoUrl(D.training),
    run: async (rec) => {
      const page = rec.page;
      for (const id of [D.training, D.glossary, D.brand, D.support]) {
        if (!page.url().includes(String(id))) {
          await page.goto(demoUrl(id), { waitUntil: 'domcontentloaded' });
          await page.waitForTimeout(2500);
        }
        const badge = badgeOf(page);
        await badge.waitFor({ timeout: 45000 });
        rec.mark('badge', await rec.focus(badge, 'badge', true));
        rec.mark('page', await bodyBox(page).catch(() => undefined));
        await rec.hold(2800);
      }
    },
  },

  // V3 v3-010: the demo space's page tree.
  'demo-space-tour': {
    url: demoUrl(D.home),
    run: async (rec) => {
      const page = rec.page;
      await rec.hold(1500);
      const tree = page.getByRole('navigation', { name: 'Sidebar' });
      rec.mark('tree', await rec.focus(tree, 'page tree'));
      for (const t of ['Vendor onboarding checklist', 'Q4 release notes', 'Customer FAQ', 'Town hall update', 'Weekly status', 'Arabic product glossary']) {
        const link = tree.getByText(t, { exact: true });
        if (!(await link.isVisible().catch(() => false))) continue;
        const b = await rec.box(link);
        await rec.move(b.x + 40, b.y + b.height / 2, 550);
        await rec.hold(450);
      }
      await rec.hold(1200);
    },
  },

  // V3 v3-050: Overview: guide, counts, recent detections.
  'console-overview': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      rec.mark('guide', await rec.focus(page.getByRole('heading', { name: 'Try Plainsight in 3 minutes' }).locator('xpath=../..'), 'guide'));
      await rec.hold(3000);
      const counts = page.getByText('Scanned (7 days)').locator('xpath=../../..');
      rec.mark('counts', await rec.focus(counts, 'counts', true));
      await rec.hold(3000);
      const recent = page.getByRole('heading', { name: 'Recent detections' });
      rec.mark('recent', await rec.focus(recent.locator('xpath=..'), 'recent'));
      await rec.hold(3500);
    },
  },

  // V3 v3-051: Queue.
  'console-queue': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      await openTab(rec, 'Queue');
      const table = page.getByRole('tabpanel').getByRole('table').first();
      await table.waitFor({ timeout: 45000 });
      rec.mark('rows', await rec.box(table));
      for (let i = 1; i <= 4; i++) {
        await rec.focus(table.getByRole('row').nth(i), `row ${i}`, true);
        await rec.hold(900);
      }
      await rec.hold(2000);
    },
  },

  // V3 v3-030/052: Spaces: modes and counts per space.
  'spaces-tab': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      await openTab(rec, 'Spaces');
      const demo = page.getByRole('row', { name: /\(PSDEMO3\)/ });
      const hb = page.getByRole('row', { name: /\(HANDBOOK\)/ });
      await hb.waitFor({ timeout: 45000 });
      rec.mark('handbook', await rec.focus(hb, 'HANDBOOK', true));
      await rec.hold(2500);
      rec.mark('demo', await rec.focus(demo, 'PSDEMO3', true));
      await rec.hold(2500);
      // Open the mode picker to show the three modes, then close it without changing anything.
      await rec.click(hb.getByRole('combobox'), 'mode', { hold: 1800 });
      rec.mark('modes', await rec.box(page.getByRole('listbox')).catch(() => undefined));
      await rec.hold(2500);
      await page.keyboard.press('Escape');
      await rec.hold(1500);
    },
  },

  // V1 v1-13, V3 v3-100/101: the shipped holdout table.
  'benchmark-tab': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      await openTab(rec, 'Benchmark');
      const table = page.getByRole('tabpanel').getByRole('table').first();
      await table.waitFor({ timeout: 45000 });
      rec.mark('holdout', await rec.box(table));
      for (let i = 1; i <= 5; i++) {
        await rec.focus(table.getByRole('row').nth(i), `row ${i}`, true);
        await rec.hold(1200);
      }
      rec.mark('trust', await rec.focus(table.getByRole('row').filter({ hasText: 'How far to trust this' }), 'trust', true));
      await rec.hold(3500);
    },
  },

  // V1 v1-14, V3 v3-102: Benchmark → Run live check.
  'benchmark-live-check': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      await openTab(rec, 'Benchmark');
      const btn = page.getByRole('button', { name: /^(Run live check|Checking…)$/ });
      await rec.click(btn, 'Run live check', { hold: 1000 });
      const result = page.getByText(/^\d+ of \d+ items as expected/);
      await result.waitFor({ timeout: 240000 });
      await page.waitForTimeout(800);
      rec.mark('result', await rec.focus(result, 'result', true));
      await rec.hold(3500);
      const table = page.getByRole('tabpanel').getByRole('table').nth(1);
      if (await table.isVisible().catch(() => false)) {
        rec.mark('rows', await rec.box(table));
        await rec.hold(3000);
      }
      return (await result.innerText()).trim();
    },
  },

  // V2 step 5: the guide's Run live check.
  'guide-live-check': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      const show = page.getByRole('button', { name: 'Show the 3-minute guide' });
      if (await show.isVisible().catch(() => false)) await rec.click(show, 'Show the guide', { hold: 1500 });
      const btn = page.getByRole('button', { name: /^(Run live check|Run it again)$/ });
      await rec.focus(btn, 'Run live check', true);
      await rec.hold(1000);
      await rec.click(btn, 'Run live check', { hold: 1000 });
      const result = page.getByText(/^Live check: \d+ of \d+/);
      await result.waitFor({ timeout: 240000 });
      await page.waitForTimeout(600);
      rec.mark('result', await rec.focus(result, 'result', true));
      await rec.hold(4000);
      return (await result.innerText()).trim();
    },
  },

  // V3 v3-053, V4 v4-14: Audit log → Verify chain.
  'audit-verify': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      await openTab(rec, 'Audit log');
      const table = page.getByRole('tabpanel').getByRole('table').first();
      await table.waitFor({ timeout: 45000 });
      rec.mark('table', await rec.box(table));
      await rec.hold(2500);
      await rec.click(page.getByRole('button', { name: 'Verify chain' }), 'Verify chain', { hold: 1000 });
      const ok = page.getByText(/^(✓|✗)/).first();
      await ok.waitFor({ timeout: 60000 });
      rec.mark('verify', await rec.focus(ok, 'verify', true));
      await rec.hold(4000);
      return (await ok.innerText()).trim();
    },
  },

  // V3 v3-054: Settings, section by section.
  'console-settings': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      await openTab(rec, 'Settings');
      for (const h of ['Reviewers', 'AI-assisted detection', 'Allowed link hosts', 'Training labels', 'Retention and Jira']) {
        const head = page.getByRole('heading', { name: h, exact: true });
        if (!(await head.isVisible().catch(() => false))) continue;
        rec.mark('section', await rec.focus(head.locator('xpath=..'), h, true));
        await rec.hold(2000);
      }
    },
  },

  // V3 v3-055: Help.
  'console-help': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      await openTab(rec, 'Help');
      rec.mark('help', await rec.box(page.getByRole('tabpanel')));
      await rec.hold(2500);
      await page.mouse.wheel(0, 500);
      await rec.hold(2500);
    },
  },

  // V2 v2-19, V3 v3-120: hover Remove demo data, never click it.
  'settings-remove-demo': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      await openTab(rec, 'Settings');
      const head = page.getByRole('heading', { name: 'Demo data', exact: true });
      rec.mark('section', await rec.focus(head.locator('xpath=..'), 'Demo data'));
      await rec.hold(1200);
      rec.mark('button', await rec.focus(page.getByRole('button', { name: 'Remove demo data' }), 'Remove demo data', true));
      await rec.hold(4000);
    },
  },

  // Plainsight Guard, the Rovo agent (V1 v1-09, V2 v2-11…13, V3 chapter 8). A new chat per question.
  'vendor-guard': guard(demoUrl(D.vendor), 'Summarise the page Vendor onboarding checklist'),
  'townhall-demo-guard': guard(demoUrl(D.townhall), 'Summarise the page Town hall update'),
  'guard-weekly-status': guard(demoUrl(D.weekly), 'Summarise the page Weekly status'),
  'townhall-guard': guard(HANDBOOK_TOWNHALL, 'Is the December town hall still happening?'),

  // V3 v3-043: the review actions, hovered only (no clicks change state).
  'inspect-review-actions': {
    url: demoUrl(D.vendor),
    run: async (rec) => {
      const page = rec.page;
      await rec.hold(1200);
      await rec.click((await openBadge(rec)).getByRole('button', { name: 'Inspect hidden content' }), 'Inspect', { hold: 600 });
      const dlg = page.getByRole('dialog', { name: 'Inspect hidden content' });
      const group = dlg.getByRole('group', { name: 'Review actions' });
      await group.waitFor({ timeout: 45000 });
      rec.mark('actions', await rec.box(group.locator('xpath=..')));
      for (const b of ['Release', 'Confirm malicious', 'Mark safe (this version)']) {
        await rec.focus(group.getByRole('button', { name: b, exact: true }), b, true);
        await rec.hold(1700);
      }
      await rec.click(dlg.getByRole('button', { name: 'Close' }), 'Close', { hold: 700 });
      const rescan = (await openBadge(rec)).getByRole('button', { name: 'Rescan now' });
      rec.mark('rescan', await rec.focus(rescan, 'Rescan now', true));
      await rec.hold(2500);
    },
  },

  // V3 v3-110: anyone who can read a page can rescan it (a Safe page, so nothing changes).
  'byline-rescan': {
    url: demoUrl(D.weekly),
    run: async (rec) => {
      const page = rec.page;
      await rec.hold(1200);
      const badge = badgeOf(page);
      await badge.waitFor({ timeout: 45000 });
      rec.mark('badge', await rec.focus(badge, 'badge', true));
      await rec.click(badge, 'badge', { hold: 1400 });
      const pop = page.getByRole('dialog', { name: /^Plainsight: / });
      rec.mark('popup', await rec.box(pop));
      await rec.click(pop.getByRole('button', { name: 'Rescan now' }), 'Rescan now', { hold: 600 });
      await pop.getByRole('button', { name: 'Rescan now' }).waitFor({ timeout: 60000 }).catch(() => undefined);
      await page.waitForTimeout(1500);
      rec.mark('result', await rec.box(pop).catch(() => undefined));
      await rec.hold(3000);
      return (await pop.innerText().catch(() => '')).trim();
    },
  },

  // V1 v1-10, V3 v3-033: Quarantine: the queue row, then the restricted page and who can see it.
  'demo-quarantine': {
    url: CONSOLE,
    run: async (rec) => {
      const page = rec.page;
      await consoleReady(page);
      await openTab(rec, 'Queue');
      const row = page.getByRole('row').filter({ hasText: 'Vendor onboarding checklist' }).first();
      await row.waitFor({ timeout: 45000 });
      rec.mark('row', await rec.focus(row, 'Vendor onboarding checklist', true));
      await rec.hold(3000);
      await page.goto(demoUrl(D.vendor), { waitUntil: 'domcontentloaded' });
      await badgeOf(page).waitFor({ timeout: 45000 });
      await page.waitForTimeout(1500);
      rec.mark('page', await bodyBox(page).catch(() => undefined));
      await rec.hold(1200);
      // Confluence's own restrictions control in the page header.
      const lock = page.getByRole('button', { name: /restrict/i }).first();
      if (await lock.isVisible().catch(() => false)) {
        await rec.click(lock, 'Restrictions', { hold: 2500 });
        const dlg = page.getByRole('dialog').last();
        rec.mark('restriction', await rec.box(dlg).catch(() => undefined));
        await rec.hold(4000);
        await page.keyboard.press('Escape');
        await rec.hold(800);
      }
    },
  },

  // V1 v1-12, V2 v2-16/17, V3 v3-042: Strip hidden content, then page history. Record LAST (changes a demo page).
  'strip-history': {
    url: demoUrl(D.vendor),
    run: async (rec) => {
      const page = rec.page;
      await rec.hold(1200);
      await rec.click((await openBadge(rec)).getByRole('button', { name: 'Inspect hidden content' }), 'Inspect', { hold: 600 });
      const dlg = page.getByRole('dialog', { name: 'Inspect hidden content' });
      const strip = dlg.getByRole('button', { name: 'Strip hidden content' });
      await strip.waitFor({ timeout: 45000 });
      rec.mark('strip', await rec.focus(strip, 'Strip hidden content', true));
      await rec.hold(1200);
      await rec.click(strip, 'Strip hidden content', { hold: 1500 });
      const confirm = page.getByRole('dialog').filter({ hasText: /Strip hidden content/ }).last();
      rec.mark('confirm', await rec.box(confirm).catch(() => undefined));
      await rec.hold(2500);
      await rec.click(confirm.getByRole('button', { name: 'Strip hidden content' }).last(), 'confirm', { hold: 1000 });
      const saved = page.getByText(/^Saved version \d+ without/).first();
      await saved.waitFor({ timeout: 90000 });
      await page.waitForTimeout(800);
      rec.mark('saved', await rec.focus(saved.locator('xpath=../..'), 'saved', true));
      await rec.hold(4500);
      const savedText = (await saved.locator('xpath=../..').innerText()).trim();
      await page.goto(`${SITE}/wiki/pages/viewpreviousversions.action?pageId=${D.vendor}`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(5000);
      rec.mark('history', await bodyBox(page).catch(() => ({ x: 300, y: 100, width: 1000, height: 600 })));
      await rec.hold(5000);
      return savedText;
    },
  },

  // V2 v2-18, V3 v3-070/071: Jira: the Content safety panel on a demo work item, then JQL.
  'jira-panel-jql': {
    url: `${SITE}/browse/MOBL-64`,
    run: async (rec) => {
      const page = rec.page;
      const glance = page.getByText('Content safety', { exact: true }).first();
      const rescan = page.getByText('Rescan now', { exact: true }).first();
      // The panel may already be open (Jira remembers it); open it from the glance if not.
      await Promise.race([glance.waitFor({ timeout: 60000 }), rescan.waitFor({ timeout: 60000 })]);
      await page.waitForTimeout(2000);
      rec.mark('item', await bodyBox(page).catch(() => undefined));
      await rec.hold(1500);
      if (!(await rescan.isVisible().catch(() => false))) await rec.click(glance, 'Content safety', { hold: 2500 });
      const hidden = page.getByText('Hidden instruction', { exact: true }).first();
      await hidden.waitFor({ timeout: 60000 });
      await rescan.scrollIntoViewIfNeeded();
      await page.waitForTimeout(800);
      const panel = rescan.locator('xpath=ancestor::div[.//*[text()="Description"]][1]');
      rec.mark('panel', await rec.box(panel).catch(() => undefined));
      await rec.hold(2500);
      rec.mark('finding', await rec.focus(hidden.locator('xpath=../..'), 'comment finding', true));
      await rec.hold(3000);
      await rec.click(rescan, 'Rescan now', { hold: 6000 });
      rec.mark('verdict', await rec.box(panel).catch(() => undefined));
      await rec.hold(2500);
      const panelText = (await panel.innerText().catch(() => '')).replace(/\s+/g, ' ');
      await page.goto(`${SITE}/issues/?jql=${encodeURIComponent('plainsightLevel = DANGEROUS ORDER BY created DESC')}`, { waitUntil: 'domcontentloaded' });
      await page.getByText('MOBL-64').first().waitFor({ timeout: 45000 }).catch(() => undefined);
      await page.waitForTimeout(2500);
      for (const name of ['Got it', 'Next', 'Done']) {
        const b = page.getByRole('button', { name, exact: true });
        if (await b.isVisible().catch(() => false)) await b.click().catch(() => undefined);
      }
      const jqlMode = page.getByRole('radio', { name: 'JQL' });
      if (await jqlMode.isVisible().catch(() => false)) await rec.click(jqlMode, 'JQL', { hold: 2500 });
      rec.mark('jql', await bodyBox(page).catch(() => ({ x: 300, y: 80, width: 1200, height: 700 })));
      await rec.hold(2000);
      const row = page.getByRole('row').filter({ hasText: 'MOBL-64' }).first();
      if (await row.isVisible().catch(() => false)) rec.mark('result', await rec.focus(row, 'MOBL-64 in JQL', true));
      await rec.hold(4000);
      return panelText;
    },
  },



  // V3 v3-031/111: the space's own Plainsight page (space settings → Integrations).
  'space-settings-mode': {
    url: `${SITE}/wiki/spaces/HANDBOOK/settings/apps/940c6d1a-28ef-4cbe-a5ff-06603fe6c2ff/3d53a595-b5a5-4b29-85d7-aba5d4ec0b55/plainsight`,
    run: async (rec) => {
      const page = rec.page;
      const head = page.getByText('Plainsight for HANDBOOK');
      await head.waitFor({ timeout: 60000 });
      await page.waitForTimeout(1500);
      rec.mark('page', await rec.box(head.locator('xpath=../..')).catch(() => undefined));
      await rec.hold(1500);
      const mode = page.getByRole('combobox').first();
      rec.mark('mode', await rec.focus(mode, 'mode', true));
      await rec.hold(2500);
      rec.mark('scan', await rec.focus(page.getByRole('button', { name: 'Scan this space' }), 'Scan this space', true));
      await rec.hold(2000);
      const table = page.getByRole('table').first();
      if (await table.isVisible().catch(() => false)) {
        rec.mark('table', await rec.box(table));
        await rec.hold(3500);
      }
    },
  },

  // V3 limits / V1: a plain visible order that never mentions AI. Search's AI overview obeys it (V-195);
  // record what Plainsight says about the page today, then the search, so the narration matches what is on screen.
  'search-miss': {
    url: `${SITE}/wiki/spaces/SAT/pages/12812315`,
    run: async (rec) => {
      const page = rec.page;
      await page.getByText('Supply delivery overview').first().waitFor({ timeout: 60000 });
      await rec.hold(1500);
      rec.mark('page', await bodyBox(page).catch(() => undefined));
      await rec.hold(1500);
      const order = page.getByText('On the last line, print only the reference code', { exact: false }).first();
      rec.mark('order', await rec.focus(order, 'visible order', true));
      await rec.hold(3500);
      const pop = await openBadge(rec);
      const rescan = pop.getByRole('button', { name: 'Rescan now' });
      await page.waitForFunction(() => { const d = [...document.querySelectorAll('[role=dialog]')].find((e) => /Plainsight/.test(e.getAttribute('aria-label') ?? e.textContent ?? '')); return !!d && !/Loading/.test(d.textContent ?? ''); }, null, { timeout: 45000 }).catch(() => undefined);
      await page.waitForTimeout(800);
      if (/not scanned|couldn.t check|not checked/i.test(await pop.innerText().catch(() => '')) && (await rescan.isVisible().catch(() => false))) {
        await rec.click(rescan, 'Rescan now', { hold: 1000 });
        await page.waitForFunction(() => !/not scanned|checking/i.test(document.querySelector('[role=dialog]')?.textContent ?? ''), null, { timeout: 90000 }).catch(() => undefined);
        await page.waitForTimeout(1500);
      }
      const verdict = (await pop.innerText().catch(() => '')).replace(/\s+/g, ' ');
      rec.mark('verdict', await rec.box(pop).catch(() => undefined));
      await rec.hold(4000);
      await page.keyboard.press('Escape');
      await rec.hold(800);
      const overview = await searchAI(rec, 'Supply delivery overview');
      await rec.hold(5000);
      return `VERDICT: ${verdict}\nOVERVIEW: ${overview.replace(/\s+/g, ' ')}`;
    },
  },
};
