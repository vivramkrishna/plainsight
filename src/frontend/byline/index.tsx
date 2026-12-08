// Byline popup (§11.1): verdict, one detail line, Inspect hidden content (opens the Inspect view in a modal), Rescan now.
import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Button, Inline, Modal, ModalBody, ModalFooter, ModalHeader, ModalTitle, ModalTransition, Stack, Text } from '@forge/react';
import { call, isFail } from '../shared/api';
import { ErrorBox, Loading, Pad, VerdictHeader } from '../shared/components';
import { InspectPanel } from '../shared/inspect-panel';
import type { Fail, VerdictView } from '../../forge/resolvers/contract';

function App() {
  const [v, setV] = useState<VerdictView | undefined>();
  const [err, setErr] = useState<Fail | undefined>();
  const [scanning, setScanning] = useState(false);
  const [note, setNote] = useState<string | undefined>();
  const [inspecting, setInspecting] = useState(false);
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
    setNote(undefined);
    const before = v?.scannedAt;
    const q = await call('rescan', {});
    if (isFail(q)) {
      // A refusal (rescanned a moment ago) is a note under the verdict; anything else replaces the view.
      if (q.status === 429) setNote(q.error);
      else setErr(q);
      setScanning(false);
      return;
    }
    let changed = false;
    for (let i = 0; i < 10 && !changed; i++) {
      await new Promise((res) => setTimeout(res, 2000));
      const r = await load();
      changed = !isFail(r) && !!r.scannedAt && r.scannedAt !== before;
    }
    if (!changed) setNote('Still checking. The result will be here the next time you open this badge.');
    setScanning(false);
  };
  if (err) return <Pad><ErrorBox e={err} /></Pad>;
  if (!v) return <Pad><Loading /></Pad>;
  return (
    <Pad>
      <Stack space="space.150">
        <VerdictHeader v={v} />
        {!v.scanned ? <Text>This page has not been checked yet. Choose Rescan now to check it.</Text> : null}
        <Inline space="space.100">
          {v.level !== 'SAFE' && v.scanned ? <Button appearance="primary" onClick={() => setInspecting(true)}>Inspect hidden content</Button> : null}
          <Button isDisabled={scanning} onClick={rescan}>{scanning ? 'Scanning…' : 'Rescan now'}</Button>
        </Inline>
        {note ? <Text size="small">{note}</Text> : null}
        <ModalTransition>
          {inspecting ? (
            <Modal width="x-large" onClose={() => { setInspecting(false); void load(); }}>
              <ModalHeader><ModalTitle>Inspect hidden content</ModalTitle></ModalHeader>
              <ModalBody><InspectPanel product="confluence" contentId={v.item.contentId} /></ModalBody>
              <ModalFooter><Button onClick={() => { setInspecting(false); void load(); }}>Close</Button></ModalFooter>
            </Modal>
          ) : null}
        </ModalTransition>
      </Stack>
    </Pad>
  );
}

ForgeReconciler.render(<App />);
