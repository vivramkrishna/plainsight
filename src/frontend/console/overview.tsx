// Overview tab (§11.3): 3-minute guide, first-run setup, stat tiles, recent detections, backfill progress.
import React, { useEffect, useState } from 'react';
import { Box, Button, Heading, Inline, ProgressBar, SectionMessage, Select, Stack, Text, xcss } from '@forge/react';
import { call, isFail } from '../shared/api';
import { ErrorBox, Loading } from '../shared/components';
import { backfillFraction, backfillText, errorText, MODE_OPTIONS, ms } from '../shared/format';
import { loadSpaceNames, QueueTable } from './queue';
import { GuideCard } from './guide-card';
import type { Fail, OverviewView } from '../../forge/resolvers/contract';
import type { Mode } from '../../shared/types';

const TILE = xcss({ borderRadius: 'radius.medium' });
const Tile = ({ label, value }: { label: string; value: string | number }) => (
  <Box padding="space.150" backgroundColor="color.background.neutral" xcss={TILE}>
    <Stack space="space.050">
      <Text size="small">{label}</Text>
      <Heading size="small">{String(value)}</Heading>
    </Stack>
  </Box>
);

export function OverviewTab() {
  const [o, setO] = useState<OverviewView | undefined>();
  const [err, setErr] = useState<Fail | undefined>();
  const [msg, setMsg] = useState<string | undefined>();
  const load = async () => {
    const r = await call('getOverview', {});
    if (isFail(r)) setErr(r);
    else {
      setErr(undefined);
      setO(r);
    }
    return r;
  };
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => void load(), []);
  useEffect(() => void loadSpaceNames().then(setNames), []);
  // Poll while seeding or a backfill runs.
  useEffect(() => {
    const busy = (o?.seed && (o.seed.status === 'queued' || o.seed.status === 'running')) || o?.latestBackfill?.status === 'running';
    if (!busy) return;
    const t = setTimeout(() => void load(), 3000);
    return () => clearTimeout(t);
  }, [o]);
  if (err) return <ErrorBox e={err} />;
  if (!o) return <Loading />;
  const act = async <T,>(p: Promise<T | Fail>, ok: (r: T) => string) => {
    const r = await p;
    setMsg(isFail(r) ? errorText(r) : ok(r as T));
    await load();
  };
  const firstRun = !o.checklist.anyScans || !o.checklist.demoLoaded;
  return (
    <Stack space="space.300">
      <GuideCard
        o={o}
        onSeed={() => act(call('seedDemo', {}), (r) => `Loading demo space ${r.spaceKey}: ${r.pages} pages. This takes about a minute.`)}
        onLiveCheck={() => act(call('runLiveCheck', {}), (r) => `Live check: ${r.rows.filter((x) => x.pass).length} of ${r.rows.length} demo items as expected.`)}
      />
      {firstRun ? (
        <SectionMessage appearance="information" title="Set up Plainsight for your site">
          <Stack space="space.150">
            <Text>1. Choose how Plainsight protects content by default (you can set each space separately in Spaces).</Text>
            <Select inputId="default-mode" options={MODE_OPTIONS} value={MODE_OPTIONS.find((m) => m.value === o.defaultMode)} onChange={(v: { value: Mode }) => void act(call('saveSettings', { defaultMode: v.value }), () => 'Default mode saved. Open Spaces to set a different mode for an individual space.')} />
            <Text>2. Scan existing content (new and edited content is scanned automatically).</Text>
            <Inline><Button onClick={() => act(call('startBackfill', {}), (r) => `Scanning ${r.progress.spaces.length} spaces${r.progress.projects.length ? ` and ${r.progress.projects.length} Jira projects` : ''}, with their comments and attachments.`)}>Scan existing content</Button></Inline>
          </Stack>
        </SectionMessage>
      ) : null}
      {o.latestBackfill && o.latestBackfill.status === 'running' ? (
        <Stack space="space.050">
          <Text>{backfillText(o.latestBackfill)}</Text>
          <ProgressBar value={backfillFraction(o.latestBackfill)} ariaLabel="Backfill progress" />
        </Stack>
      ) : null}
      {msg ? <Text>{msg}</Text> : null}
      <Inline space="space.150" shouldWrap>
        <Tile label="Scanned (7 days)" value={o.stats.scanned7d} />
        <Tile label="Flagged" value={o.stats.flagged} />
        <Tile label="Quarantined" value={o.stats.quarantined} />
        <Tile label="Median scan time" value={ms(o.stats.medianScanMs)} />
        <Tile label="AI checks today" value={o.stats.llmEnabled ? `${o.stats.llmCallsToday} / ${o.stats.llmDailyCap}` : 'off'} />
      </Inline>
      <Heading size="small">Recent detections</Heading>
      <QueueTable rows={o.recent} canReview onChanged={load} spaceNames={names} emptyText="Nothing flagged yet. Plainsight checks pages as they are created or edited; use Spaces to scan existing content." />
    </Stack>
  );
}
