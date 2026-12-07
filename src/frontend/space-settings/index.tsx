// Space settings (§11.4): this space's mode, its flagged items, and review for space admins.
import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Button, Heading, Select, Stack, Text } from '@forge/react';
import { call, isFail } from '../shared/api';
import { ErrorBox, Loading, Pad } from '../shared/components';
import { MODE_OPTIONS, errorText } from '../shared/format';
import { QueueTable } from '../console/queue';
import type { Fail, Req, Res } from '../../forge/resolvers/contract';

type View = Exclude<Res<'getSpaceView'>, Fail>;

function App() {
  const [v, setV] = useState<View | undefined>();
  const [err, setErr] = useState<Fail | undefined>();
  const [msg, setMsg] = useState<string | undefined>();
  const load = async () => {
    const r = await call('getSpaceView', {});
    if (isFail(r)) setErr(r);
    else setV(r);
  };
  useEffect(() => void load(), []);
  if (err) return <Pad><ErrorBox e={err} /></Pad>;
  if (!v) return <Pad><Loading /></Pad>;
  const setMode = async (mode: Req<'setSpaceMode'>['mode']) => {
    const r = await call('setSpaceMode', { spaceKey: v.spaceKey, mode });
    setMsg(isFail(r) ? errorText(r) : 'Mode saved for this space. Choose Scan this space to check existing content.');
    await load();
  };
  const scan = async () => {
    const r = await call('startBackfill', { spaceKeys: [v.spaceKey] });
    setMsg(isFail(r) ? errorText(r) : 'Scanning this space. Results appear below as pages are checked.');
  };
  return (
    <Pad>
      <Stack space="space.200">
        <Heading size="medium">Plainsight for {v.spaceKey}</Heading>
        <Text>Protection mode{v.modeIsDefault ? ' (site default)' : ''}:</Text>
        <Select
          inputId="space-mode"
          value={MODE_OPTIONS.find((o) => o.value === v.mode)}
          options={[...MODE_OPTIONS, { label: 'Use the site default', value: 'default' }]}
          onChange={(o: { value: Req<'setSpaceMode'>['mode'] }) => void setMode(o.value)}
        />
        <Button onClick={scan}>Scan this space</Button>
        {msg ? <Text>{msg}</Text> : null}
        <QueueTable rows={v.rows} canReview={v.canReview} onChanged={load} emptyText="Nothing flagged in this space. Choose Scan this space to check existing pages." />
      </Stack>
    </Pad>
  );
}

ForgeReconciler.render(<App />);
