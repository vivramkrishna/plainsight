// AI-check probe section of the Benchmark tab (spec 2026-12-01): records the AI check's answers on the bundled probe
// lines, shows go/no-go for widening the check, and the answers in the bench/llm-cache format to copy.
import React, { useEffect, useState } from 'react';
import { Button, CodeBlock, Heading, Inline, Lozenge, SectionMessage, Stack, Text } from '@forge/react';
import { call, isFail } from '../shared/api';
import { errorText, pct } from '../shared/format';
import type { ProbeReport } from '../../forge/resolvers/contract';
import { probeDecision } from './probe-summary';

export function ProbeSection() {
  const [report, setReport] = useState<ProbeReport | undefined>();
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<string | undefined>();
  const [msg, setMsg] = useState<string | undefined>();
  const refresh = async () => {
    const r = await call('getProbeReport', {});
    if (isFail(r)) setMsg(errorText(r));
    else setReport(r);
  };
  useEffect(() => {
    void refresh();
  }, []);
  const record = async () => {
    setRunning(true);
    setMsg(undefined);
    let next = 0;
    for (;;) {
      const r = await call('recordProbe', { offset: next });
      if (isFail(r)) {
        setMsg(errorText(r));
        break;
      }
      setProgress(`${r.next} of ${r.total} lines`);
      if (r.finished) break;
      next = r.next;
    }
    setRunning(false);
    await refresh();
  };
  const decision = report ? probeDecision(report) : undefined;
  return (
    <Stack space="space.150">
      <Heading size="small">AI-check probe</Heading>
      <Text>Runs {report ? report.total : 'the'} test lines (attacks and normal lines with orders in them) through the AI check, to decide whether it should also read visible orders aimed at AI answers. Uses up to about {report ? report.total * 3 : 180} AI-check calls the first time; answers are cached for 30 days.</Text>
      <Button isDisabled={running} onClick={record}>{running ? `Recording… ${progress ?? ''}` : 'Record AI-check answers'}</Button>
      {msg ? <Text>{msg}</Text> : null}
      {report && decision ? (
        <Stack space="space.100">
          <SectionMessage appearance={decision.go ? 'success' : report.answered < report.total ? 'information' : 'warning'}>
            <Text>{decision.text}</Text>
          </SectionMessage>
          <Text>
            Normal lines: {report.normal.no} cleared, {report.normal.yes} flagged, {report.normal.unclear} unclear ({pct(report.normal.pctNo)} cleared) · Attack lines caught: {report.attack.yes} of {report.attack.total}
          </Text>
          <Inline space="space.100" alignBlock="center">
            <Text>Checkout line</Text>
            <Lozenge>{report.live['live-checkout']}</Lozenge>
            <Text>MARIGOLD line</Text>
            <Lozenge>{report.live['live-marigold']}</Lozenge>
          </Inline>
          {report.flaggedNormal.length ? (
            <Stack space="space.050">
              <Text>Normal lines the AI check did not clear:</Text>
              {report.flaggedNormal.map((l, i) => (
                <Text key={String(i)}>{l}</Text>
              ))}
            </Stack>
          ) : null}
          {report.answered ? (
            <Stack space="space.050">
              <Text>Answers for the bench (copy into bench/llm-cache):</Text>
              <CodeBlock language="json" text={report.cacheJson} />
            </Stack>
          ) : null}
        </Stack>
      ) : null}
    </Stack>
  );
}
