// Jira issue context (§11.5): verdicts for the description and each comment, with the shared Inspect panel.
import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Button, Stack, Text } from '@forge/react';
import { call, isFail } from '../shared/api';
import { ErrorBox, Loading, Pad, VerdictHeader } from '../shared/components';
import { InspectPanel } from '../shared/inspect-panel';
import type { Fail, IssueContextView } from '../../forge/resolvers/contract';

function App() {
  const [v, setV] = useState<IssueContextView | undefined>();
  const [err, setErr] = useState<Fail | undefined>();
  const [open, setOpen] = useState<string | undefined>();
  useEffect(() => {
    void call('getIssueContext', {}).then((r) => (isFail(r) ? setErr(r) : setV(r)));
  }, []);
  if (err) return <Pad><ErrorBox e={err} /></Pad>;
  if (!v) return <Pad><Loading /></Pad>;
  if (!v.items.length) return <Pad><Text>This work item has not been checked yet. Edit and save it to request a check, then reopen Content safety.</Text></Pad>;
  return (
    <Pad>
      <Stack space="space.200">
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
      </Stack>
    </Pad>
  );
}

ForgeReconciler.render(<App />);
