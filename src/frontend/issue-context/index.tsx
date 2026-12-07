// Jira issue context (§11.5): verdicts for the description and each comment, Rescan now (polls up to 20 s), and the
// shared Inspect panel.
import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Button, SectionMessage, Stack, Text } from '@forge/react';
import { call, isFail } from '../shared/api';
import { ErrorBox, Loading, Pad, VerdictHeader } from '../shared/components';
import { InspectPanel } from '../shared/inspect-panel';
import type { Fail, IssueContextView } from '../../forge/resolvers/contract';
import { allRefreshed, checkedAt, POLL_ATTEMPTS, POLL_INTERVAL_MS, rescanNotice, rescanTargets, type RescanNotice } from './rescan';

function App() {
  const [v, setV] = useState<IssueContextView | undefined>();
  const [err, setErr] = useState<Fail | undefined>();
  const [open, setOpen] = useState<string | undefined>();
  const [scanning, setScanning] = useState(false);
  const [notice, setNotice] = useState<RescanNotice | undefined>();
  const load = async () => {
    const r = await call('getIssueContext', {});
    if (isFail(r)) setErr(r);
    else {
      setErr(undefined);
      setV(r);
    }
    return r;
  };
  useEffect(() => void load(), []);
  const rescan = async () => {
    if (!v) return;
    setScanning(true);
    setNotice(undefined);
    const ids = rescanTargets(v);
    const queued: string[] = [];
    const fails: Fail[] = [];
    for (const id of ids) {
      const q = await call('rescan', { product: 'jira', contentId: id });
      if (isFail(q)) fails.push(q);
      else queued.push(id);
    }
    let timedOut = false;
    if (queued.length) {
      const before = checkedAt(v, queued);
      timedOut = true;
      for (let i = 0; i < POLL_ATTEMPTS; i++) {
        await new Promise((res) => setTimeout(res, POLL_INTERVAL_MS));
        const r = await load();
        if (!isFail(r) && allRefreshed(before, r)) {
          timedOut = false;
          break;
        }
      }
    }
    setNotice(rescanNotice(queued.length, fails, timedOut));
    setScanning(false);
  };
  if (err) return <Pad><ErrorBox e={err} /></Pad>;
  if (!v) return <Pad><Loading /></Pad>;
  const neverChecked = !v.items.some((i) => i.scanned);
  return (
    <Pad>
      <Stack space="space.200">
        {neverChecked ? <Text>This work item has not been checked yet. Choose Rescan now to check it.</Text> : null}
        {v.items.map((i) => (
          <Stack key={i.item.contentId} space="space.100">
            <Text weight="bold">{i.item.kind === 'jira-comment' ? 'Comment' : 'Description'}</Text>
            <VerdictHeader v={i} />
            {i.level !== 'SAFE' && i.scanned ? (
              open === i.item.contentId ? (
                <InspectPanel product="jira" contentId={i.item.contentId} />
              ) : (
                <Button onClick={() => setOpen(i.item.contentId)}>Inspect</Button>
              )
            ) : null}
          </Stack>
        ))}
        {notice ? <SectionMessage appearance={notice.appearance}><Text>{notice.text}</Text></SectionMessage> : null}
        <Button isDisabled={scanning} onClick={rescan}>{scanning ? 'Scanning…' : 'Rescan now'}</Button>
      </Stack>
    </Pad>
  );
}

ForgeReconciler.render(<App />);
