// What the Settings tab saves: only the fields it edits. Modes belong to the Spaces tab and the default mode to the
// Overview, so a Settings form opened earlier never writes back stale values for them (8 Dec, lost HANDBOOK mode).
import type { SettingsView } from '../../forge/resolvers/contract';

export type SettingsPatch = Pick<SettingsView, 'reviewers' | 'llmEnabled' | 'llmDailyCap' | 'allowHosts' | 'benignLabels' | 'retentionDays' | 'jiraProjects'>;

export function settingsPatch(s: SettingsView, llmDailyCap: number, retentionDays: number): SettingsPatch {
  return { reviewers: s.reviewers, llmEnabled: s.llmEnabled, llmDailyCap, allowHosts: s.allowHosts, benignLabels: s.benignLabels, retentionDays, jiraProjects: s.jiraProjects };
}
