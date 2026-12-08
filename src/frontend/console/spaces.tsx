// Spaces tab (§11.3): per-space mode, counts, scan now.
import React, { useEffect, useState } from 'react';
import { Button, DynamicTable, Select, Stack, Text } from '@forge/react';
import { call, isFail } from '../shared/api';
import { ErrorBox, Loading } from '../shared/components';
import { errorText, MODE_OPTIONS, spaceLabel } from '../shared/format';
import type { Fail, Req, SpaceRow } from '../../forge/resolvers/contract';

export function SpacesTab() {
  const [rows, setRows] = useState<SpaceRow[] | undefined>();
  const [err, setErr] = useState<Fail | undefined>();
  const [msg, setMsg] = useState<string | undefined>();
  const load = async () => {
    const r = await call('listSpaces', {});
    if (isFail(r)) setErr(r);
    else setRows(r.rows);
  };
  useEffect(() => void load(), []);
  if (err) return <ErrorBox e={err} />;
  if (!rows) return <Loading />;
  if (!rows.length) return <Text>No spaces are available to scan. Ask a Confluence admin to check the app’s space access, then reload this view.</Text>;
  const opts = [{ label: 'Site default', value: 'default' }, ...MODE_OPTIONS];
  const setMode = async (spaceKey: string, mode: Req<'setSpaceMode'>['mode']) => {
    const r = await call('setSpaceMode', { spaceKey, mode });
    setMsg(isFail(r) ? errorText(r) : `${spaceKey}: mode saved. Choose Scan now to check existing content.`);
    await load();
  };
  const scan = async (spaceKey: string) => {
    const r = await call('startBackfill', { spaceKeys: [spaceKey] });
    setMsg(isFail(r) ? errorText(r) : `Scanning ${spaceKey}. Open Queue to review findings as checks finish.`);
  };
  return (
    <Stack space="space.200">
      {msg ? <Text>{msg}</Text> : null}
      <DynamicTable
        rowsPerPage={50}
        head={{ cells: [{ key: 's', content: 'Space' }, { key: 'm', content: 'Mode' }, { key: 'n', content: 'Scanned' }, { key: 'f', content: 'Flagged' }, { key: 'a', content: '' }] }}
        rows={rows.map((r) => ({
          key: r.spaceKey,
          cells: [
            { key: 's', content: <Text>{r.name ? `${r.name} (${r.spaceKey})` : spaceLabel(r.spaceKey, {})}</Text> },
            { key: 'm', content: <Select inputId={`mode-${r.spaceKey}`} options={opts} value={r.modeIsDefault ? opts[0] : opts.find((o) => o.value === r.mode)} onChange={(o: { value: Req<'setSpaceMode'>['mode'] }) => void setMode(r.spaceKey, o.value)} /> },
            { key: 'n', content: <Text>{r.scanned}</Text> },
            { key: 'f', content: <Text>{r.flagged}</Text> },
            { key: 'a', content: <Button appearance="subtle" onClick={() => scan(r.spaceKey)}>Scan now</Button> },
          ],
        }))}
      />
    </Stack>
  );
}
