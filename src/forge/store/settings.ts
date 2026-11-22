// App settings in KVS `settings:v1` (§10.2). Reads merge stored values over defaults, so a new field never
// breaks an older install. Writes go through the settings-write resolver (admin only, §8.9) and are audited.

import type { Mode } from '../../shared/types';
import { DEFAULT_BENIGN_LABELS } from '../../shared/brand';
import type { Kv } from '../platform/ports';

export interface Settings {
  defaultMode: Mode;
  modes: Record<string, Mode>;
  reviewers: string[];
  llmEnabled: boolean;
  llmDailyCap: number;
  allowHosts: string[];
  benignLabels: string[];
  retentionDays: number;
  jiraProjects: string[];
  features: { twg: boolean; fireDrill: boolean };
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  defaultMode: 'warn',
  modes: {},
  reviewers: [],
  llmEnabled: true,
  llmDailyCap: 500,
  allowHosts: [],
  benignLabels: [...DEFAULT_BENIGN_LABELS],
  retentionDays: 90,
  jiraProjects: [],
  features: { twg: false, fireDrill: false },
};

export const SETTINGS_KEY = 'settings:v1';
const MODES: readonly Mode[] = ['observe', 'warn', 'quarantine'];

export async function loadSettings(kv: Kv): Promise<Settings> {
  const stored = (await kv.get<Partial<Settings>>(SETTINGS_KEY)) ?? {};
  return sanitize({ ...DEFAULT_SETTINGS, ...stored, features: { ...DEFAULT_SETTINGS.features, ...stored.features } });
}

export async function saveSettings(kv: Kv, patch: Partial<Settings>): Promise<Settings> {
  const current = await loadSettings(kv);
  const next = sanitize({ ...current, ...patch, features: { ...current.features, ...patch.features } });
  await kv.set(SETTINGS_KEY, next);
  return next;
}

export function modeFor(settings: Settings, spaceKey?: string): Mode {
  return (spaceKey && settings.modes[spaceKey]) || settings.defaultMode;
}

/** Validates every field; anything malformed falls back to the default (settings come from a UI). */
export function sanitize(s: Settings): Settings {
  const strs = (v: unknown, max = 200) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 255).slice(0, max) : []);
  const modes: Record<string, Mode> = {};
  if (s.modes && typeof s.modes === 'object') for (const [k, v] of Object.entries(s.modes)) if (MODES.includes(v) && /^[A-Za-z0-9_~-]{1,255}$/.test(k)) modes[k] = v;
  const int = (v: unknown, lo: number, hi: number, d: number) => (Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? (v as number) : d);
  return {
    defaultMode: MODES.includes(s.defaultMode) ? s.defaultMode : DEFAULT_SETTINGS.defaultMode,
    modes,
    reviewers: strs(s.reviewers, 50),
    llmEnabled: typeof s.llmEnabled === 'boolean' ? s.llmEnabled : DEFAULT_SETTINGS.llmEnabled,
    llmDailyCap: int(s.llmDailyCap, 0, 100_000, DEFAULT_SETTINGS.llmDailyCap),
    allowHosts: strs(s.allowHosts).map((h) => h.toLowerCase()),
    benignLabels: strs(s.benignLabels).map((l) => l.toLowerCase()),
    retentionDays: int(s.retentionDays, 7, 3650, DEFAULT_SETTINGS.retentionDays),
    jiraProjects: strs(s.jiraProjects),
    features: { twg: s.features?.twg === true, fireDrill: s.features?.fireDrill === true },
  };
}
