import React, { useState } from 'react';
import { Button, ButtonGroup, SectionMessage, Text } from '@forge/react';
import { call, isFail } from './api';
import type { ItemKey } from '../../forge/resolvers/contract';

export function ReviewButtons({ item, onDone }: { item: ItemKey; onDone: () => void }) {
  const [msg, setMsg] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const run = async (name: 'release' | 'confirm' | 'markSafe') => {
    setBusy(true);
    const r = await call(name, item);
    setBusy(false);
    setMsg(isFail(r) ? r.error : `Done: ${r.status}`);
    if (!isFail(r)) onDone();
  };
  return (
    <>
      <ButtonGroup>
        <Button appearance="primary" isDisabled={busy} onClick={() => run('release')}>Release</Button>
        <Button appearance="danger" isDisabled={busy} onClick={() => run('confirm')}>Confirm malicious</Button>
        <Button isDisabled={busy} onClick={() => run('markSafe')}>Mark safe (this version)</Button>
      </ButtonGroup>
      {msg ? (
        <SectionMessage appearance="information">
          <Text>{msg}</Text>
        </SectionMessage>
      ) : null}
    </>
  );
}
