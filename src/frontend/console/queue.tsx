// Queue tab (§11.3): flagged, quarantined and ready-to-release items, filters, detail panel, bulk release.
import React, { useEffect, useState } from 'react';
import { Button, Checkbox, DynamicTable, Inline, Modal, ModalBody, ModalFooter, ModalHeader, ModalTitle, ModalTransition, Select, Stack, Text } from '@forge/react';
import { call, isFail } from '../shared/api';
import { ErrorBox, LevelLozenge, Loading } from '../shared/components';
import { InspectPanel } from '../shared/inspect-panel';
import { clip, errorText, itemKey, parseItemKey, relativeTime, spaceLabel, statusLabel, TRUST_LABEL } from '../shared/format';
import type { Fail, ItemKey, QueueRow } from '../../forge/resolvers/contract';
import type { Level } from '../../shared/types';

const LEVEL_FILTER = [
  { label: 'All flagged', value: '' },
  { label: 'Hidden instruction', value: 'DANGEROUS' },
  { label: 'Needs a look', value: 'SUSPICIOUS' },
  { label: "Couldn't check", value: 'UNKNOWN' },
];
const STATUS_FILTER = [
  { label: 'Open (flagged, quarantined, ready)', value: '' },
  { label: 'Quarantined', value: 'quarantined' },
  { label: 'Flagged', value: 'flagged' },
  { label: 'Ready to release', value: 'ready_to_release' },
  { label: 'Confirmed malicious', value: 'confirmed' },
  { label: 'Released', value: 'released' },
  { label: 'Reviewed safe', value: 'allowlisted' },
];

/** Space key → name, from listSpaces; tables show names instead of keys. */
export async function loadSpaceNames(): Promise<Record<string, string>> {
  const r = await call('listSpaces', {});
  return isFail(r) ? {} : Object.fromEntries(r.rows.filter((x) => x.name).map((x) => [x.spaceKey, x.name!]));
}

export function QueueTable({ rows, canReview, onChanged, selectable = false, selected, onToggle, emptyText, spaceNames = {} }: {
  rows: QueueRow[];
  spaceNames?: Record<string, string>;
  /** What to say when there are no rows; the default suits the Queue tab and its filters. */
  emptyText?: string;
  canReview: boolean;
  onChanged: () => void;
  selectable?: boolean;
  selected?: Set<string>;
  onToggle?: (key: string) => void;
}) {
  const [open, setOpen] = useState<ItemKey | undefined>();
  if (!rows.length) return <Text>{emptyText ?? 'No items to show in this view. Try different Queue filters, or open Spaces to scan a space.'}</Text>;
  return (
    <Stack space="space.200">
      <DynamicTable
        rowsPerPage={25}
        head={{ cells: [
          ...(selectable ? [{ key: 'sel', content: '', width: 4 }] : []),
          { key: 'level', content: 'Level', width: 12 }, { key: 'title', content: 'Content', width: 22 }, { key: 'space', content: 'Space', width: 14 },
          { key: 'reason', content: 'What was found', width: 26 }, { key: 'author', content: 'Author', width: 8 }, { key: 'first', content: 'First flagged', width: 8 }, { key: 'status', content: 'Status', width: 10 }, { key: 'open', content: '' },
        ] }}
        rows={rows.map((r) => ({
          key: itemKey(r),
          cells: [
            ...(selectable ? [{ key: 'sel', content: <Checkbox isChecked={selected?.has(itemKey(r)) ?? false} onChange={() => onToggle?.(itemKey(r))} label="" /> }] : []),
            { key: 'level', content: <LevelLozenge level={r.level} /> },
            { key: 'title', content: <Text>{clip(r.title ?? r.contentId, 60)}{r.kind !== 'page' ? ` (${r.kind})` : ''}</Text> },
            { key: 'space', content: <Text>{spaceLabel(r.spaceKey, spaceNames)}</Text> },
            { key: 'reason', content: <Text>{clip(r.headline, 80)}</Text> },
            { key: 'author', content: <Text size="small">{r.authorTrust ? TRUST_LABEL[r.authorTrust] : ''}</Text> },
            { key: 'first', content: <Text size="small">{relativeTime(r.firstFlaggedAt)}</Text> },
            { key: 'status', content: <Text>{statusLabel(r.status)}</Text> },
            { key: 'open', content: <Button appearance="subtle" onClick={() => setOpen({ product: r.product, contentId: r.contentId })}>Details</Button> },
          ],
        }))}
      />
      <ModalTransition>
        {open ? (
          <Modal width="x-large" onClose={() => { setOpen(undefined); onChanged(); }}>
            <ModalHeader><ModalTitle>Details</ModalTitle></ModalHeader>
            <ModalBody><InspectPanel product={open.product} contentId={open.contentId} /></ModalBody>
            <ModalFooter><Button onClick={() => { setOpen(undefined); onChanged(); }}>Close</Button></ModalFooter>
          </Modal>
        ) : null}
      </ModalTransition>
      {!canReview ? <Text size="small">Only reviewers and admins can release or confirm items.</Text> : null}
    </Stack>
  );
}

export function QueueTab() {
  const [rows, setRows] = useState<QueueRow[] | undefined>();
  const [err, setErr] = useState<Fail | undefined>();
  const [level, setLevel] = useState('');
  const [status, setStatus] = useState('');
  const [space, setSpace] = useState('');
  const [offset, setOffset] = useState(0);
  const [more, setMore] = useState(false);
  const [selected, setSelected] = useState(new Set<string>());
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState<string | undefined>();
  const [allSpaces, setAllSpaces] = useState<string[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    void call('listSpaces', {}).then((r) => {
      if (isFail(r)) return;
      setAllSpaces(r.rows.map((s) => s.spaceKey));
      setNames(Object.fromEntries(r.rows.filter((x) => x.name).map((x) => [x.spaceKey, x.name!])));
    });
  }, []);
  const load = async () => {
    const r = await call('listQueue', { ...(level ? { levels: [level as Level] } : {}), ...(status ? { statuses: [status as QueueRow['status']] } : {}), ...(space ? { spaceKey: space } : {}), offset, limit: 50 });
    if (isFail(r)) setErr(r);
    else {
      setErr(undefined);
      setRows(r.rows);
      setMore(r.more);
    }
  };
  useEffect(() => void load(), [level, status, space, offset]);
  const toggle = (k: string) => {
    const s = new Set(selected);
    if (s.has(k)) s.delete(k);
    else s.add(k);
    setSelected(s);
  };
  const bulk = async () => {
    const items = [...selected].map(parseItemKey).filter((x): x is ItemKey => !!x);
    const r = await call('bulkRelease', { items });
    setConfirm(false);
    setMsg(isFail(r) ? errorText(r) : `Released ${r.released}.${r.failed.length ? ` ${r.failed.length} failed: ${clip(r.failed[0]!.error, 120)}` : ''}`);
    setSelected(new Set());
    await load();
  };
  // All spaces, not only those on the current page of rows (which shrinks to one once a space is picked).
  const spaces = [...new Set([...allSpaces, ...(rows ?? []).map((r) => r.spaceKey).filter((s): s is string => !!s)])].sort();
  return (
    <Stack space="space.200">
      <Inline space="space.100" shouldWrap>
        <Select inputId="q-level" placeholder="Level" options={LEVEL_FILTER} value={LEVEL_FILTER.find((o) => o.value === level)} onChange={(o: { value: string }) => { setOffset(0); setLevel(o.value); }} />
        <Select inputId="q-status" placeholder="Status" options={STATUS_FILTER} value={STATUS_FILTER.find((o) => o.value === status)} onChange={(o: { value: string }) => { setOffset(0); setStatus(o.value); }} />
        <Select inputId="q-space" placeholder="Space" isClearable options={spaces.map((s) => ({ label: spaceLabel(s, names), value: s }))} value={space ? { label: spaceLabel(space, names), value: space } : undefined} onChange={(o?: { value: string } | null) => { setOffset(0); setSpace(o?.value ?? ''); }} />
        <Button isDisabled={!selected.size} onClick={() => setConfirm(true)}>Release selected ({selected.size})</Button>
      </Inline>
      {msg ? <Text>{msg}</Text> : null}
      {err ? <ErrorBox e={err} /> : !rows ? <Loading /> : <QueueTable rows={rows} canReview onChanged={load} selectable selected={selected} onToggle={toggle} spaceNames={names} />}
      <Inline space="space.100">
        <Button isDisabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 50))}>Previous</Button>
        <Button isDisabled={!more} onClick={() => setOffset(offset + 50)}>Next</Button>
      </Inline>
      <ModalTransition>
        {confirm ? (
          <Modal onClose={() => setConfirm(false)}>
            <ModalHeader><ModalTitle>Release {selected.size} items?</ModalTitle></ModalHeader>
            <ModalBody><Text>Saved access restrictions are restored where available and Plainsight labels are removed for each selected item or its parent. Findings stay on record. Review the selected items before confirming; each release is recorded in the audit log.</Text></ModalBody>
            <ModalFooter>
              <Button appearance="subtle" onClick={() => setConfirm(false)}>Cancel</Button>
              <Button appearance="primary" onClick={bulk}>Release</Button>
            </ModalFooter>
          </Modal>
        ) : null}
      </ModalTransition>
    </Stack>
  );
}
