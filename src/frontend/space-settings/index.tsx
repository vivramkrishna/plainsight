import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Spinner, Stack, Text } from '@forge/react';
import { call, isFail } from '../shared/api';
import { Pad } from '../shared/components';

function App() {
  const [v, setV] = useState<{ spaceKey: string; mode: string; rows: unknown[] } | undefined>();
  const [err, setErr] = useState<string | undefined>();
  useEffect(() => {
    void call('getSpaceView', {}).then((r) => (isFail(r) ? setErr(r.error) : setV(r)));
  }, []);
  if (err) return <Pad><Text>Couldn't load: {err}</Text></Pad>;
  if (!v) return <Pad><Spinner /></Pad>;
  return (
    <Pad>
      <Stack space="space.100">
        <Text>Space {v.spaceKey}: mode {v.mode}. Flagged items: {v.rows.length}.</Text>
      </Stack>
    </Pad>
  );
}

ForgeReconciler.render(<App />);
