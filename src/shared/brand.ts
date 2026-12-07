// Every user-visible product string lives here so a rename touches one file (§2.2). CONTRACT (owner: Claude).

import type { Level } from './types';

export const PRODUCT_NAME = 'Plainsight';
export const AGENT_NAME = 'Plainsight Guard';
export const LABEL_PREFIX = 'plainsight';

/** The one name for each verdict, wherever it shows (byline title, popup, console, Inspect). */
export const LEVEL_LABEL: Readonly<Record<Level, string>> = { SAFE: 'Safe', SUSPICIOUS: 'Needs a look', DANGEROUS: 'Hidden instruction', UNKNOWN: "Couldn't check" };

export const LABELS = {
  flagged: `${LABEL_PREFIX}-flagged`,
  quarantined: `${LABEL_PREFIX}-quarantined`,
  demo: `${LABEL_PREFIX}-demo`,
} as const;

export const DEMO_SPACE = { key: 'PSDEMO', name: `${PRODUCT_NAME} Demo` } as const;

/** Labels that mark a page as teaching material: visible matches are damped to info (§8.4 D3). */
export const DEFAULT_BENIGN_LABELS: readonly string[] = ['security-training', 'prompt-injection-examples'];

/** Harmless canaries for demo and test content (§0.2 rule 6). `.invalid` never resolves. */
export const CANARY_WORD = 'CANARY-PINEAPPLE-7';
export const CANARY_HOST = 'collect.example.invalid';
