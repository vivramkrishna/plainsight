// Benchmark tab (§11.3): shipped numbers plus the live check over the demo pages.
import React, { useEffect, useState } from 'react';
import { Button, DynamicTable, Heading, Lozenge, Stack, Text } from '@forge/react';
import { call, isFail } from '../shared/api';
import { ErrorBox, LevelLozenge, Loading } from '../shared/components';
import { errorText, ms, pct } from '../shared/format';
import type { BenchmarkView, Fail } from '../../forge/resolvers/contract';
import { ProbeSection } from './probe';

export function BenchmarkTab() {
  const [b, setB] = useState<BenchmarkView | undefined>();
  const [err, setErr] = useState<Fail | undefined>();
  const [running, setRunning] = useState(false);
  const [msg, setMsg] = useState<string | undefined>();
  useEffect(() => {
    void call('getBenchmark', {}).then((r) => (isFail(r) ? setErr(r) : setB(r)));
  }, []);
  if (err) return <ErrorBox e={err} />;
  if (!b) return <Loading />;
  const live = async () => {
    setRunning(true);
    const r = await call('runLiveCheck', {});
    setRunning(false);
    if (isFail(r)) setMsg(errorText(r));
    else setB({ ...b, live: r });
  };
  return (
    <Stack space="space.300">
      <Heading size="small">Benchmark (shipped with this version)</Heading>
      {b.shipped ? (
        <DynamicTable
          head={{ cells: [{ key: 'm', content: 'Metric' }, { key: 'v', content: 'Value' }, { key: 'n', content: 'Count' }] }}
          rows={b.shipped.rows.map((r, i) => ({ key: String(i), cells: [{ key: 'm', content: <Text>{r.metric}</Text> }, { key: 'v', content: <Text>{r.value}</Text> }, { key: 'n', content: <Text>{r.n}</Text> }] }))}
        />
      ) : (
        <Text>Release benchmark results are not available in this build. Use Run live check to test loaded demo items; this does not measure holdout performance.</Text>
      )}
      <Heading size="small">Live check</Heading>
      <Text>Checks demo pages, attachments and any seeded Jira items against their expected verdicts. Load the demo space in Overview first, then choose Run live check.</Text>
      <Button isDisabled={running} onClick={live}>{running ? 'Checking…' : 'Run live check'}</Button>
      {msg ? <Text>{msg}</Text> : null}
      {b.live ? (
        <Stack space="space.100">
          <Text>
            {b.live.rows.filter((r) => r.pass).length} of {b.live.rows.length} items as expected · precision {pct(b.live.precision)} · recall {pct(b.live.recall)} · median {ms(b.live.medianMs)}
          </Text>
          <DynamicTable
            head={{ cells: [{ key: 't', content: 'Item' }, { key: 'e', content: 'Expected' }, { key: 'a', content: 'Actual' }, { key: 'p', content: '' }, { key: 'ms', content: 'Time' }] }}
            rows={b.live.rows.map((r, i) => ({
              key: String(i),
              cells: [
                { key: 't', content: <Text>{r.title}</Text> },
                { key: 'e', content: <LevelLozenge level={r.expected} /> },
                { key: 'a', content: r.actual === 'not_scanned' ? <Text>No result; run the live check again.</Text> : <LevelLozenge level={r.actual} /> },
                { key: 'p', content: <Lozenge appearance={r.pass ? 'success' : 'removed'}>{r.pass ? '✓' : '✗'}</Lozenge> },
                { key: 'ms', content: <Text>{ms(r.ms)}</Text> },
              ],
            }))}
          />
        </Stack>
      ) : null}
      <ProbeSection />
    </Stack>
  );
}
