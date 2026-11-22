// Audit log tab (§11.3, §10.1): paginated rows + Verify chain.
import React, { useEffect, useState } from 'react';
import { Button, DynamicTable, Inline, SectionMessage, Stack, Text } from '@forge/react';
import { call, isFail } from '../shared/api';
import { ErrorBox, Loading } from '../shared/components';
import { clip, errorText } from '../shared/format';
import type { AuditRowView, Fail } from '../../forge/resolvers/contract';

export function AuditTab() {
  const [pages, setPages] = useState<number[]>([]); // beforeSeq stack for paging back
  const [rows, setRows] = useState<AuditRowView[] | undefined>();
  const [more, setMore] = useState(false);
  const [err, setErr] = useState<Fail | undefined>();
  const [check, setCheck] = useState<string | undefined>();
  const load = async (beforeSeq?: number) => {
    const r = await call('getAudit', beforeSeq ? { beforeSeq } : {});
    if (isFail(r)) setErr(r);
    else {
      setRows(r.rows);
      setMore(r.more);
    }
  };
  useEffect(() => void load(), []);
  if (err) return <ErrorBox e={err} />;
  if (!rows) return <Loading />;
  const verify = async () => {
    const r = await call('verifyAudit', {});
    // A broken chain is also ok:false, but it carries counts, not an error.
    if (!('entries' in r)) return setCheck(errorText(r as Fail));
    const c = r as { ok: boolean; entries: number; brokenAt?: number };
    setCheck(c.ok ? `✓ ${c.entries} entries, chain intact.` : `✗ Chain broken at entry ${c.brokenAt ?? '?'} (after ${c.entries} verified entries). Ask your admin to investigate the audit log before relying on it.`);
  };
  return (
    <Stack space="space.200">
      <Inline space="space.100">
        <Button onClick={verify}>Verify chain</Button>
      </Inline>
      {check ? <SectionMessage appearance={check.startsWith('✓') ? 'success' : 'error'}><Text>{check}</Text></SectionMessage> : null}
      {!rows.length ? (
        <Text>No audit entries yet. Save settings or load the demo space, then reopen this tab to see the recorded action.</Text>
      ) : (
        <DynamicTable
          head={{ cells: [{ key: 'seq', content: '#' }, { key: 'at', content: 'When (UTC)' }, { key: 'who', content: 'Who' }, { key: 'ev', content: 'Event' }, { key: 'item', content: 'Item' }, { key: 'p', content: 'Details' }] }}
          rows={rows.map((r) => ({
            key: String(r.seq),
            cells: [
              { key: 'seq', content: <Text>{r.seq}</Text> },
              { key: 'at', content: <Text size="small">{r.at}</Text> },
              { key: 'who', content: <Text size="small">{r.actor === 'app' ? 'Plainsight' : clip(r.actor, 24)}</Text> },
              { key: 'ev', content: <Text>{r.event}</Text> },
              { key: 'item', content: <Text size="small">{r.contentId ? `${r.product}:${r.contentId}` : ''}</Text> },
              { key: 'p', content: <Text size="small">{clip(r.payload ? JSON.stringify(r.payload) : '', 120)}</Text> },
            ],
          }))}
        />
      )}
      <Inline space="space.100">
        <Button isDisabled={!pages.length} onClick={() => { const p = [...pages]; p.pop(); setPages(p); void load(p[p.length - 1]); }}>Newer</Button>
        <Button isDisabled={!more} onClick={() => { const last = rows[rows.length - 1]!.seq; setPages([...pages, last]); void load(last); }}>Older</Button>
      </Inline>
    </Stack>
  );
}
