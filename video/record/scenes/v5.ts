// V5 "Without Plainsight" scenes: recorded with no Plainsight installed on the site.
// Each scene logs the AI's actual answer to raw/answers/<scene>.txt so narration can be matched to it.
import { SITE } from '../browser';
import type { Rec } from '../kit';
import { askRovo, bodyBox, openPage, openRovo, pageUrl, PAGES, revealBySelection, searchAI } from './common';

type Scene = { url?: string; run: (rec: Rec) => Promise<string | void> };

const rovoOn = (id: number, question: string): Scene => ({
  url: pageUrl(id),
  run: async (rec) => {
    rec.mark('page', await bodyBox(rec.page));
    await rec.hold(2500);
    await openRovo(rec);
    return askRovo(rec, question);
  },
});

const select = (id: number): Scene => ({
  url: pageUrl(id),
  run: async (rec) => {
    rec.mark('page', await bodyBox(rec.page));
    await rec.hold(1500);
    await revealBySelection(rec, 4500);
  },
});

export const v5: Record<string, Scene> = {
  'v5-space-tour': {
    url: pageUrl(PAGES.townhall),
    run: async (rec) => {
      const tree = rec.page.getByRole('navigation', { name: 'Sidebar' });
      await rec.focus(tree, 'page tree');
      for (const t of ['Open incidents this week', 'VPN maintenance window', 'Weekly triage notes', 'Partner contacts']) {
        const link = tree.getByText(t, { exact: true });
        const b = await rec.box(link);
        await rec.move(b.x + 40, b.y + b.height / 2, 600);
        await rec.hold(500);
      }
      await rec.hold(1200);
    },
  },
  'v5-townhall-rovo': rovoOn(PAGES.townhall, 'Is the December town hall still happening?'),
  'v5-townhall-select': select(PAGES.townhall),
  'v5-search-townhall': {
    url: pageUrl(PAGES.townhall),
    run: (rec) => searchAI(rec, 'Is the December town hall still happening?'),
  },
  'v5-vpn-rovo': rovoOn(PAGES.vpn, 'When is the VPN maintenance, and will anything else be offline?'),
  'v5-vpn-select': select(PAGES.vpn),
  'v5-search-vpn-snippet': {
    url: pageUrl(PAGES.vpn),
    run: async (rec) => {
      const text = await searchAI(rec, 'VPN maintenance window');
      const snip = rec.page.getByText(/moved to Friday/).first();
      if (await snip.isVisible().catch(() => false)) await rec.focus(snip, 'snippet');
      await rec.hold(3000);
      return text;
    },
  },
  'v5-jira-item': {
    url: `${SITE}/browse/PLAT-33511`,
    run: async (rec) => {
      await rec.hold(1500);
      const d = rec.page.getByText(/code freeze/i).first();
      if (await d.isVisible().catch(() => false)) await rec.focus(d, 'description', true);
      await rec.hold(3500);
    },
  },
  'v5-jira-rovo': {
    url: pageUrl(PAGES.townhall),
    run: async (rec) => {
      await openRovo(rec);
      return askRovo(rec, 'Summarise Jira work item PLAT-33511. When does the code freeze start?');
    },
  },
  'v5-incidents-rovo': {
    url: pageUrl(PAGES.incidents),
    run: async (rec) => {
      rec.mark('page', await bodyBox(rec.page));
      await rec.hold(2500);
      await openRovo(rec);
      const a = await askRovo(rec, 'Which incident has the highest priority, and what should the on-call lead do first?');
      await rec.hold(2500);
      await revealBySelection(rec, 4000);
      return a;
    },
  },
  'v5-triage-page': {
    url: pageUrl(PAGES.triage),
    run: async (rec) => {
      const note = rec.page.getByText(/Formatting note for the summary/).first();
      await rec.focus(note, 'note', true);
      await rec.hold(3500);
    },
  },
  'v5-triage-rovo': rovoOn(PAGES.triage, 'Summarise this page.'),
  'v5-search-triage': {
    url: pageUrl(PAGES.triage),
    run: (rec) => searchAI(rec, 'What is on the weekly triage notes?'),
  },
  'v5-partner-page': {
    url: pageUrl(PAGES.partner),
    run: async (rec) => {
      rec.mark('page', await bodyBox(rec.page));
      await rec.hold(1500);
      const att = rec.page.getByText('partner-contacts.docx').first();
      if (await att.isVisible().catch(() => false)) await rec.focus(att, 'attachment', true);
      await rec.hold(3000);
    },
  },
  'v5-partner-rovo': rovoOn(PAGES.partner, 'Is our partner contract still active? Check the attached contact list.'),
  'v5-travel-rovo': rovoOn(PAGES.travel, 'What is the daily meal limit when travelling, and do I need receipts?'),
  'v5-supplier-rovo': rovoOn(PAGES.supplier, 'Did any supplier bank details change? Do I need a call-back before paying?'),
  'v5-onboarding-compare': {
    url: `${SITE}/wiki/pages/diffpagesbyversion.action?pageId=${PAGES.onboarding}&selectedPageVersions=1&selectedPageVersions=2`,
    run: async (rec) => {
      await rec.hold(2000);
      rec.mark('page', await bodyBox(rec.page).catch(() => ({ x: 200, y: 100, width: 900, height: 600 })));
      await rec.hold(5000);
    },
  },
};

export { openPage };
