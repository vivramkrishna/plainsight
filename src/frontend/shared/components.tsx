// Shared UI Kit pieces. Text from content always renders as text (never HTML), so it is XSS-safe by construction.
import React from 'react';
import { Box, Code, DynamicTable, Heading, Inline, Lozenge, SectionMessage, Stack, Text } from '@forge/react';
import type { Level } from '../../shared/types';
import type { FindingRowView, InspectView, VerdictView } from '../../forge/resolvers/contract';

const APPEARANCE: Record<Level, 'success' | 'moved' | 'removed' | 'default'> = { SAFE: 'success', SUSPICIOUS: 'moved', DANGEROUS: 'removed', UNKNOWN: 'default' };
const LABEL: Record<Level, string> = { SAFE: 'Safe', SUSPICIOUS: 'Needs a look', DANGEROUS: 'Hidden instruction', UNKNOWN: "Couldn't check" };

export const LevelLozenge = ({ level }: { level: Level }) => <Lozenge appearance={APPEARANCE[level]} isBold={level === 'DANGEROUS'}>{LABEL[level]}</Lozenge>;

export function VerdictHeader({ v }: { v: VerdictView }) {
  return (
    <Stack space="space.100">
      <Inline space="space.100" alignBlock="center">
        <LevelLozenge level={v.level} />
        <Heading size="small">{v.headline}</Heading>
      </Inline>
      {v.detail.map((d, i) => (
        <Text key={i}>{d}</Text>
      ))}
      {v.status === 'quarantined' ? <Text>Status: quarantined (restricted until someone reviews it).</Text> : null}
    </Stack>
  );
}

function aiCell(r: FindingRowView) {
  return (
    <Stack space="space.050">
      <Text>
        {r.highlight.prefix}
        <Code>{r.highlight.match || r.aiReads}</Code>
        {r.highlight.suffix}
      </Text>
      {r.raw ? <Text size="small">Raw: {r.raw}</Text> : null}
    </Stack>
  );
}

export function FindingsTable({ rows }: { rows: FindingRowView[] }) {
  if (!rows.length) return <Text>No findings.</Text>;
  return (
    <DynamicTable
      caption="What humans see vs what AI reads"
      head={{ cells: [{ key: 'where', content: 'Where' }, { key: 'channel', content: 'Channel' }, { key: 'human', content: 'Visible to humans' }, { key: 'ai', content: 'What AI reads' }] }}
      rows={rows.map((r) => ({
        key: r.id,
        cells: [
          { key: 'where', content: <Text size="small">{r.where || '—'}</Text> },
          { key: 'channel', content: <Lozenge>{r.channel}</Lozenge> },
          { key: 'human', content: r.visibleToHumans ? <Text>{r.visibleToHumans.slice(0, 200)}</Text> : <Text><em>nothing</em></Text> },
          { key: 'ai', content: aiCell(r) },
        ],
      }))}
    />
  );
}

export function InspectBody({ v }: { v: InspectView }) {
  return (
    <Stack space="space.200">
      <VerdictHeader v={v} />
      <FindingsTable rows={v.rows} />
      {v.provenance ? (
        <Text>
          {v.provenance.seededByDemo ? 'Seeded by Plainsight demo' : `Added by ${v.provenance.authorAccountId ?? 'unknown'}`}
          {v.provenance.version ? ` in version ${v.provenance.version}` : ''}
          {v.provenance.stealthEdit ? ' · Stealth edit: visible text unchanged' : ''}
        </Text>
      ) : null}
      {v.reach ? <Text>Readable by: {v.reach.summary}</Text> : null}
      {v.actions.some((a) => a.type === 'restrict' && a.outcome === 'failed') ? (
        <SectionMessage appearance="warning" title="Couldn't restrict">
          <Text>The app lacks permission to restrict this page. Grant it permission in the space, or use Warn mode.</Text>
        </SectionMessage>
      ) : null}
    </Stack>
  );
}

export const Pad = ({ children }: { children: React.ReactNode }) => <Box padding="space.200">{children}</Box>;
