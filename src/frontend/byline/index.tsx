import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Button, Spinner, Stack, Text } from '@forge/react';
import { call, isFail } from '../shared/api';
import { Pad, VerdictHeader } from '../shared/components';
import type { VerdictView } from '../../forge/resolvers/contract';

function App() {
  const [v, setV] = useState<VerdictView | undefined>();
  const [err, setErr] = useState<string | undefined>();
  const [polling, setPolling] = useState(false);
  const load = async () => {
    const r = await call('getVerdict', {});
    if (isFail(r)) setErr(r.error);
    else setV(r);
    return r;
  };
  useEffect(() => void load(), []);
  const rescan = async () => {
    setPolling(true);
    await call('rescan', {});
    const before = v?.scannedAt;
    for (let i = 0; i < 10; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const r = await load();
      if (!isFail(r) && r.scannedAt && r.scannedAt !== before) break;
    }
    setPolling(false);
  };
  if (err) return <Pad><Text>Couldn't load: {err}</Text></Pad>;
  if (!v) return <Pad><Spinner /></Pad>;
  return (
    <Pad>
      <Stack space="space.150">
        <VerdictHeader v={v} />
        <Button isDisabled={polling} onClick={rescan}>{polling ? 'Scanning…' : 'Rescan now'}</Button>
        <Text size="small">Open "Inspect hidden content" from the page menu (•••) for details.</Text>
      </Stack>
    </Pad>
  );
}

ForgeReconciler.render(<App />);
