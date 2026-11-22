import React, { useState } from 'react';
import { Button, ButtonGroup, Modal, ModalBody, ModalFooter, ModalHeader, ModalTitle, ModalTransition, SectionMessage, Text } from '@forge/react';
import { call, isFail } from './api';
import { errorText, statusLabel } from './format';
import type { ItemKey } from '../../forge/resolvers/contract';

type Act = 'release' | 'confirm' | 'markSafe';
const COPY: Record<Act, { label: string; confirm: string }> = {
  release: { label: 'Release', confirm: 'Release restores saved access restrictions where available and removes Plainsight labels from this item or its parent. The finding stays on record. Review it before releasing.' },
  confirm: { label: 'Confirm malicious', confirm: 'Mark this finding as confirmed malicious and keep any existing quarantine. Choose Cancel if you need to review the evidence first.' },
  markSafe: { label: 'Mark safe (this version)', confirm: 'Plainsight will treat this content version as reviewed safe, restore saved access restrictions where available and remove its labels. Changed content or an engine update is checked again.' },
};

export function ReviewButtons({ item, onDone }: { item: ItemKey; onDone: () => void }) {
  const [pending, setPending] = useState<Act | undefined>();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | undefined>();
  const [busy, setBusy] = useState(false);
  const run = async (name: Act) => {
    setBusy(true);
    const r = await call(name, item);
    setBusy(false);
    setPending(undefined);
    setMsg(isFail(r) ? { ok: false, text: errorText(r) } : { ok: true, text: `Review saved: ${statusLabel(r.status)}. Check the updated status and evidence above.` });
    if (!isFail(r)) onDone();
  };
  return (
    <>
      <ButtonGroup label="Review actions">
        <Button appearance="primary" isDisabled={busy} onClick={() => setPending('release')}>{COPY.release.label}</Button>
        <Button appearance="danger" isDisabled={busy} onClick={() => setPending('confirm')}>{COPY.confirm.label}</Button>
        <Button isDisabled={busy} onClick={() => setPending('markSafe')}>{COPY.markSafe.label}</Button>
      </ButtonGroup>
      {msg ? (
        <SectionMessage appearance={msg.ok ? 'success' : 'error'}>
          <Text>{msg.text}</Text>
        </SectionMessage>
      ) : null}
      <ModalTransition>
        {pending ? (
          <Modal onClose={() => setPending(undefined)}>
            <ModalHeader>
              <ModalTitle>{COPY[pending].label}?</ModalTitle>
            </ModalHeader>
            <ModalBody>
              <Text>{COPY[pending].confirm}</Text>
            </ModalBody>
            <ModalFooter>
              <Button appearance="subtle" onClick={() => setPending(undefined)}>Cancel</Button>
              <Button appearance={pending === 'confirm' ? 'danger' : 'primary'} isDisabled={busy} onClick={() => run(pending)}>{COPY[pending].label}</Button>
            </ModalFooter>
          </Modal>
        ) : null}
      </ModalTransition>
    </>
  );
}
