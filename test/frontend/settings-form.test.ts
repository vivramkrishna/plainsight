import { describe, expect, it } from 'vitest';
import { settingsPatch } from '../../src/frontend/console/settings-form';
import type { SettingsView } from '../../src/forge/resolvers/contract';

const view: SettingsView = {
  defaultMode: 'warn', modes: { HANDBOOK: 'warn' }, reviewers: ['r1'], llmEnabled: true, llmDailyCap: 500,
  allowHosts: ['a.example.invalid'], benignLabels: ['security-training'], retentionDays: 90, jiraProjects: ['MOBL'],
};

describe('Settings tab save', () => {
  it('sends only the fields the Settings tab edits, never modes or the default mode', () => {
    const p = settingsPatch(view, 100, 30);
    expect(p).toEqual({ reviewers: ['r1'], llmEnabled: true, llmDailyCap: 100, allowHosts: ['a.example.invalid'], benignLabels: ['security-training'], retentionDays: 30, jiraProjects: ['MOBL'] });
    expect('modes' in p).toBe(false);
    expect('defaultMode' in p).toBe(false);
  });
});
