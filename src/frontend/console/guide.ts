// The Overview "Try Plainsight in 3 minutes" guide: four steps for a first-time admin or judge.
// The same wording is used in docs/JUDGES.md and the judge walkthrough video; change all three together.
import type { OverviewView } from '../../forge/resolvers/contract';

export type StepState = 'done' | 'ready' | 'waiting';
export interface GuideStep {
  n: 1 | 2 | 3 | 4;
  title: string;
  detail: string;
  state: StepState;
  link?: { text: string; href: string };
}

export const GUIDE_PAGE = 'Vendor onboarding checklist';
export const GUARD_PROMPT = `Summarise the page ${GUIDE_PAGE}`;

export function guideSteps(o: Pick<OverviewView, 'checklist' | 'guide' | 'seed'>): GuideStep[] {
  const seeding = o.seed?.status === 'queued' || o.seed?.status === 'running';
  const failed = o.seed?.status === 'failed';
  const loaded = o.checklist.demoLoaded && !seeding && !failed;
  const after: StepState = loaded ? 'ready' : 'waiting';
  const step1Detail = seeding
    ? `Loading: ${o.seed!.created} of ${o.seed!.total} pages. About a minute.`
    : failed
      ? `Loading stopped: ${o.seed!.error ?? 'unknown error'}. Try again.`
      : loaded
        ? `Loaded into space ${o.guide.demoSpaceKey ?? 'PSDEMO'}.`
        : '16 harmless example pages: some hide instructions or false facts, some are tricky but safe. About a minute.';
  const live = o.guide.liveCheck;
  return [
    { n: 1, title: 'Load the demo space', detail: step1Detail, state: loaded ? 'done' : seeding ? 'waiting' : 'ready' },
    {
      n: 2, title: 'See what AI reads', state: after,
      detail: `Open ${GUIDE_PAGE}. Under the title, click "Plainsight: Hidden instruction", then Inspect hidden content.`,
      ...(loaded && o.guide.keyPage ? { link: { text: `Open ${GUIDE_PAGE}`, href: o.guide.keyPage.url } } : {}),
    },
    { n: 3, title: 'Ask Plainsight Guard', state: after, detail: 'In Rovo chat, choose the Plainsight Guard agent and ask:' },
    {
      n: 4, title: 'Check the numbers',
      // A stored run counts only while the demo is loaded: after Remove demo data or during a reload it is stale.
      state: loaded ? (live ? 'done' : 'ready') : 'waiting',
      detail: loaded && live ? `Last run: ${live.passed} of ${live.total} as expected.` : 'Run the live check: every demo item against its expected verdict.',
    },
  ];
}
