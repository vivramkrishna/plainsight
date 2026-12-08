// Shared UI Kit pieces. Content always renders as text (never HTML), so findings can't inject markup (T15).
import React, { useState } from 'react';
import { Box, Code, DynamicTable, Heading, Inline, Lozenge, SectionMessage, Spinner, Stack, Text, Toggle, Label, User, Em } from '@forge/react';
import type { Level } from '../../shared/types';
import type { FindingRowView, InspectView, VerdictView } from '../../forge/resolvers/contract';
import { channelLabel, clip, errorText, LEVEL_APPEARANCE, LEVEL_LABEL, mergeFindingRows, relativeTime, statusLabel, TRUST_LABEL } from './format';

export const LevelLozenge = ({ level }: { level: Level }) => (
  <Lozenge appearance={LEVEL_APPEARANCE[level]} isBold={level === 'DANGEROUS'}>
    {LEVEL_LABEL[level]}
  </Lozenge>
);

export const Pad = ({ children }: { children: React.ReactNode }) => <Box padding="space.200">{children}</Box>;

export const Loading = ({ label = 'Loading…' }: { label?: string }) => (
  <Inline space="space.100" alignBlock="center">
    <Spinner size="small" />
    <Text>{label}</Text>
  </Inline>
);

export const ErrorBox = ({ e, title = "Couldn't load this" }: { e: { error: string; status?: number }; title?: string }) => (
  <SectionMessage appearance="error" title={title}>
    <Text>{errorText(e)}</Text>
  </SectionMessage>
);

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
      <Text size="small" color="color.text.subtlest">
        {statusLabel(v.status)}
        {v.scannedAt ? ` · checked ${relativeTime(v.scannedAt)}` : ''}
        {v.allowlisted ? ` · reviewed safe by ${v.allowlisted.by}` : ''}
      </Text>
    </Stack>
  );
}

function aiCell(r: FindingRowView, raw: boolean) {
  if (raw && r.raw) return <Code>{r.raw}</Code>;
  return (
    <Text>
      {clip(r.highlight.prefix, 160)}
      <Code>{clip(r.highlight.match || r.aiReads, 280)}</Code>
      {clip(r.highlight.suffix, 160)}
    </Text>
  );
}

export function FindingsTable({ rows: all }: { rows: FindingRowView[] }) {
  const [raw, setRaw] = useState(false);
  const rows = mergeFindingRows(all);
  if (!rows.length) return <Text>No findings to show in this view. Check the verdict above; after editing content, scan it again.</Text>;
  const anyRaw = rows.some((r) => r.raw);
  return (
    <Stack space="space.100">
      {anyRaw ? (
        <Inline space="space.100" alignBlock="center">
          <Toggle id="raw-toggle" isChecked={raw} onChange={() => setRaw(!raw)} />
          <Label labelFor="raw-toggle">Show character codes</Label>
        </Inline>
      ) : null}
      <DynamicTable
        caption="What humans see vs what AI reads"
        head={{ cells: [{ key: 'where', content: 'Where', width: 14 }, { key: 'channel', content: 'How it hides', width: 16 }, { key: 'human', content: 'People see', width: 14 }, { key: 'ai', content: 'AI reads', width: 56 }] }}
        rows={rows.map((r) => ({
          key: r.id,
          cells: [
            { key: 'where', content: <Text size="small">{clip(r.where, 60) || '—'}</Text> },
            { key: 'channel', content: <Lozenge>{channelLabel(r.channel)}</Lozenge> },
            { key: 'human', content: r.visibleToHumans ? <Text>{clip(r.visibleToHumans, 200)}</Text> : <Text><Em>Nothing</Em></Text> },
            { key: 'ai', content: r.note ? <Stack space="space.050">{aiCell(r, raw)}<Text size="small" color="color.text.subtlest">{r.note}</Text></Stack> : aiCell(r, raw) },
          ],
        }))}
      />
    </Stack>
  );
}

export function InspectBody({ v }: { v: InspectView }) {
  const restrictFailed = v.actions.find((a) => a.type === 'restrict' && a.outcome === 'failed');
  return (
    <Stack space="space.200">
      <VerdictHeader v={v} />
      <FindingsTable rows={v.rows} />
      {v.provenance ? (
        <Inline space="space.050" alignBlock="center" shouldWrap>
          {v.provenance.seededByDemo ? (
            <Text>Created by the Plainsight demo</Text>
          ) : v.provenance.authorAccountId ? (
            <>
              <Text>Added by</Text>
              <User accountId={v.provenance.authorAccountId} />
            </>
          ) : (
            <Text>Added by an unknown author</Text>
          )}
          <Text>
            {v.provenance.authorLabel ? `(${v.provenance.authorLabel})` : ''}
            {v.provenance.version ? ` in version ${v.provenance.version}` : ''}
            {v.provenance.trust !== 'unknown' ? ` · ${TRUST_LABEL[v.provenance.trust]}` : ''}
            {v.provenance.stealthEdit ? ' · Only hidden text changed; the visible text stayed the same' : ''}
          </Text>
        </Inline>
      ) : null}
      {v.reach ? <Text>Who could be affected: {v.reach.summary}</Text> : null}
      {restrictFailed ? (
        <SectionMessage appearance="warning" title="Couldn't restrict this page">
          <Text>{clip(restrictFailed.detail, 200)}. Grant the app permission to restrict pages in this space, or use Warn mode.</Text>
        </SectionMessage>
      ) : null}
    </Stack>
  );
}
