// Byline popup (§11.1): verdict, one detail line, Rescan now (polls up to 20 s), pointer to Inspect.
import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Button, Stack, Text } from '@forge/react';
import { call, isFail } from '../shared/api';
import { ErrorBox, Loading, Pad, VerdictHeader } from '../shared/components';
import type { Fail, VerdictView } from '../../forge/resolvers/contract';

function App() {
  const [v, setV] = useState<VerdictView | undefined>();
  const [err, setErr] = useState<Fail | undefined>();
  const [scanning, setScanning] = useState(false);
  const load = async () => {
    const r = await call('getVerdict', {});
    if (isFail(r)) setErr(r);
    else {
      setErr(undefined);
      setV(r);
    }
    return r;
  };
  useEffect(() => void load(), []);
  const rescan = async () => {
    setScanning(true);
    const before = v?.scannedAt;
    const q = await call('rescan', {});
    if (isFail(q)) {
      setErr(q);
      setScanning(false);
      return;
    }
    for (let i = 0; i < 10; i++) {
      await new Promise((res) => setTimeout(res, 2000));
      const r = await load();
      if (!isFail(r) && r.scannedAt && r.scannedAt !== before) break;
    }
    setScanning(false);
  };
  if (err) return <Pad><ErrorBox e={err} /></Pad>;
  if (!v) return <Pad><Loading /></Pad>;
  return (
    <Pad>
      <Stack space="space.150">
        <VerdictHeader v={v} />
        {!v.scanned ? <Text>This page has not been checked yet. Choose Rescan now, then reopen this view to check the result.</Text> : null}
        <Button isDisabled={scanning} onClick={rescan}>{scanning ? 'Scanning…' : 'Rescan now'}</Button>
        {v.level !== 'SAFE' && v.scanned ? <Text size="small">To see exactly what was found, open ••• → Inspect hidden content.</Text> : null}
      </Stack>
    </Pad>
  );
}

ForgeReconciler.render(<App />);
