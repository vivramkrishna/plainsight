import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Spinner, Stack, Text } from '@forge/react';
import { call, isFail } from '../shared/api';
import { Pad, VerdictHeader } from '../shared/components';
import type { IssueContextView } from '../../forge/resolvers/contract';

function App() {
  const [v, setV] = useState<IssueContextView | undefined>();
  const [err, setErr] = useState<string | undefined>();
  useEffect(() => {
    void call('getIssueContext', {}).then((r) => (isFail(r) ? setErr(r.error) : setV(r)));
  }, []);
  if (err) return <Pad><Text>Couldn't load: {err}</Text></Pad>;
  if (!v) return <Pad><Spinner /></Pad>;
  return (
    <Pad>
      <Stack space="space.200">
        {v.items.map((i) => (
          <VerdictHeader key={i.item.contentId} v={i} />
        ))}
      </Stack>
    </Pad>
  );
}

ForgeReconciler.render(<App />);
