// "Strip hidden content" (P2-4): the owner removes what no reader can see, as a new page version under their name.
import React, { useState } from 'react';
import { Button, List, ListItem, Modal, ModalBody, ModalFooter, ModalHeader, ModalTitle, ModalTransition, SectionMessage, Stack, Text } from '@forge/react';
import { call, isFail } from './api';
import { errorText } from './format';
import type { ItemKey, StripView } from '../../forge/resolvers/contract';

export const STRIP_COPY = {
  label: 'Strip hidden content',
  confirm:
    'Plainsight saves a new version of this page without the text readers can’t see (hidden text, text that vanishes in dark mode, invisible characters, editor-only notes and instruction-like alt text). What readers see stays the same. You can restore the old version from page history.',
  kinds: {
    'hidden-text': 'Hidden text',
    comment: 'HTML comment',
    placeholder: 'Editor-only placeholder',
    'invisible-characters': 'Invisible characters',
    'alt-text': 'Image alt text',
  } as Record<string, string>,
};

/** Shown for flagged Confluence pages and blog posts; the server allows only the owner, reviewers and admins. */
export function StripButton({ item, onDone }: { item: ItemKey; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: true; view: StripView } | { ok: false; text: string } | undefined>();
  const run = async () => {
    setBusy(true);
    const r = await call('stripHidden', item);
    setBusy(false);
    setOpen(false);
    if (isFail(r)) setResult({ ok: false, text: errorText(r) });
    else {
      setResult({ ok: true, view: r });
      onDone();
    }
  };
  return (
    <Stack space="space.100">
      <Button isDisabled={busy} onClick={() => setOpen(true)}>{STRIP_COPY.label}</Button>
      {result?.ok === false ? (
        <SectionMessage appearance="error">
          <Text>{result.text}</Text>
        </SectionMessage>
      ) : null}
      {result?.ok ? (
        <SectionMessage appearance="success" title={`Saved version ${result.view.version} without ${result.view.removed.length} hidden item${result.view.removed.length === 1 ? '' : 's'}`}>
          <List type="unordered">
            {result.view.removed.map((r, i) => (
              <ListItem key={`r${i}`}>
                <Text>{`${STRIP_COPY.kinds[r.kind] ?? r.kind}: “${r.text}”`}</Text>
              </ListItem>
            ))}
          </List>
          {result.view.left.length ? <Text>{`Left in place: ${result.view.left.map((l) => l.reason).join(' ')}`}</Text> : null}
          <Text>Plainsight is checking the new version now. Reopen Inspect to see the result, or restore the old version from page history.</Text>
        </SectionMessage>
      ) : null}
      <ModalTransition>
        {open ? (
          <Modal onClose={() => setOpen(false)}>
            <ModalHeader>
              <ModalTitle>{STRIP_COPY.label}?</ModalTitle>
            </ModalHeader>
            <ModalBody>
              <Text>{STRIP_COPY.confirm}</Text>
            </ModalBody>
            <ModalFooter>
              <Button appearance="subtle" onClick={() => setOpen(false)}>Cancel</Button>
              <Button appearance="primary" isDisabled={busy} onClick={run}>{STRIP_COPY.label}</Button>
            </ModalFooter>
          </Modal>
        ) : null}
      </ModalTransition>
    </Stack>
  );
}
