import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Button, DynamicTable, Heading, Inline, Spinner, Stack, Tab, TabList, TabPanel, Tabs, Text } from '@forge/react';
import { call, isFail } from '../shared/api';
import { LevelLozenge, Pad } from '../shared/components';
import type { OverviewView, QueueRow } from '../../forge/resolvers/contract';

function QueueTable({ rows }: { rows: QueueRow[] }) {
  if (!rows.length) return <Text>No flagged content.</Text>;
  return (
    <DynamicTable
      head={{ cells: [{ key: 'l', content: 'Level' }, { key: 't', content: 'Title' }, { key: 's', content: 'Space' }, { key: 'h', content: 'Reason' }, { key: 'st', content: 'Status' }] }}
      rows={rows.map((r) => ({ key: `${r.product}:${r.contentId}`, cells: [
        { key: 'l', content: <LevelLozenge level={r.level} /> },
        { key: 't', content: <Text>{r.title ?? r.contentId}</Text> },
        { key: 's', content: <Text>{r.spaceKey ?? ''}</Text> },
        { key: 'h', content: <Text>{r.headline ?? ''}</Text> },
        { key: 'st', content: <Text>{r.status}</Text> },
      ] }))}
    />
  );
}

function App() {
  const [o, setO] = useState<OverviewView | undefined>();
  const [q, setQ] = useState<QueueRow[]>([]);
  const [err, setErr] = useState<string | undefined>();
  const [msg, setMsg] = useState<string | undefined>();
  const load = async () => {
    const [ov, qu] = await Promise.all([call('getOverview', {}), call('listQueue', {})]);
    if (isFail(ov)) setErr(ov.error);
    else setO(ov);
    if (!isFail(qu)) setQ(qu.rows);
  };
  useEffect(() => void load(), []);
  if (err) return <Pad><Text>Couldn't load: {err}</Text></Pad>;
  if (!o) return <Pad><Spinner /></Pad>;
  const loadDemo = async () => {
    const r = await call('seedDemo', {});
    setMsg(isFail(r) ? r.error : `Loading demo space ${r.spaceKey} (${r.pages} pages)… refresh in a minute.`);
  };
  const liveCheck = async () => {
    const r = await call('runLiveCheck', {});
    setMsg(isFail(r) ? r.error : `Live check: ${r.rows.filter((x) => x.pass).length}/${r.rows.length} pages as expected · precision ${r.precision ?? 'n/a'} · recall ${r.recall ?? 'n/a'} · median ${r.medianMs ?? 'n/a'} ms`);
  };
  const backfill = async () => {
    const r = await call('startBackfill', {});
    setMsg(isFail(r) ? r.error : `Scanning ${r.progress.spaces.length} spaces…`);
  };
  return (
    <Pad>
      <Tabs id="console">
        <TabList>
          <Tab>Overview</Tab>
          <Tab>Queue</Tab>
        </TabList>
        <TabPanel>
          <Stack space="space.200">
            <Heading size="medium">Plainsight</Heading>
            <Text>Scanned (7 days): {o.stats.scanned7d} · Flagged: {o.stats.flagged} · Quarantined: {o.stats.quarantined} · Median scan: {o.stats.medianScanMs ?? 'n/a'} ms · AI checks today: {o.stats.llmCallsToday}/{o.stats.llmDailyCap}</Text>
            {!o.checklist.anyScans ? <Text>No scans yet. Scan existing content to start.</Text> : null}
            {o.seed && o.seed.status !== 'done' ? <Text>Demo space: {o.seed.status} ({o.seed.created}/{o.seed.total}){o.seed.error ? ` · ${o.seed.error}` : ''}</Text> : null}
            <Inline space="space.100">
              {!o.checklist.demoLoaded ? <Button onClick={loadDemo}>Load demo space</Button> : <Button onClick={liveCheck}>Run live check</Button>}
              <Button onClick={backfill}>Scan existing content</Button>
            </Inline>
            {msg ? <Text>{msg}</Text> : null}
            <QueueTable rows={o.recent} />
          </Stack>
        </TabPanel>
        <TabPanel>
          <QueueTable rows={q} />
        </TabPanel>
      </Tabs>
    </Pad>
  );
}

ForgeReconciler.render(<App />);
