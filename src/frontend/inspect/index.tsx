import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Spinner, Stack, Text } from '@forge/react';
import { call, isFail } from '../shared/api';
import { InspectBody, Pad } from '../shared/components';
import { ReviewButtons } from '../shared/review-buttons';
import type { InspectView } from '../../forge/resolvers/contract';

function App() {
  const [v, setV] = useState<InspectView | undefined>();
  const [err, setErr] = useState<string | undefined>();
  const load = async () => {
    const r = await call('getInspect', {});
    if (isFail(r)) setErr(r.error);
    else setV(r);
  };
  useEffect(() => void load(), []);
  if (err) return <Pad><Text>Couldn't load: {err}</Text></Pad>;
  if (!v) return <Pad><Spinner /></Pad>;
  return (
    <Pad>
      <Stack space="space.200">
        <InspectBody v={v} />
        {v.canReview && v.scanned ? <ReviewButtons item={{ product: v.item.product, contentId: v.item.contentId }} onDone={load} /> : <Text size="small">Need a change? Ask an admin to review this in the Plainsight console.</Text>}
      </Stack>
    </Pad>
  );
}

ForgeReconciler.render(<App />);
