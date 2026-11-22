// Inspect panel shared by the content action, the console queue and the Jira panel (§11.2).
import React, { useEffect, useState } from 'react';
import { Stack, Text } from '@forge/react';
import { call, isFail } from './api';
import { ErrorBox, InspectBody, Loading } from './components';
import { ReviewButtons } from './review-buttons';
import { StripButton } from './strip-button';
import type { Fail, InspectView, Product } from '../../forge/resolvers/contract';

export function InspectPanel({ product, contentId }: { product?: Product; contentId?: string }) {
  const [v, setV] = useState<InspectView | undefined>();
  const [err, setErr] = useState<Fail | undefined>();
  const load = async () => {
    const r = await call('getInspect', { ...(product ? { product } : {}), ...(contentId ? { contentId } : {}) });
    if (isFail(r)) setErr(r);
    else setV(r);
  };
  useEffect(() => void load(), [product, contentId]);
  if (err) return <ErrorBox e={err} />;
  if (!v) return <Loading label="Reading this content…" />;
  return (
    <Stack space="space.200">
      <InspectBody v={v} />
      {v.canReview && v.scanned ? (
        <ReviewButtons item={{ product: v.item.product, contentId: v.item.contentId }} onDone={load} />
      ) : v.level !== 'SAFE' ? (
        <Text size="small">Think this is wrong? Ask a Confluence admin or a Plainsight reviewer to review it in the Plainsight console.</Text>
      ) : null}
      {v.scanned && v.item.product === 'confluence' && (v.item.kind === 'page' || v.item.kind === 'blogpost') && (v.level === 'DANGEROUS' || v.level === 'SUSPICIOUS') ? (
        <StripButton item={{ product: v.item.product, contentId: v.item.contentId }} onDone={load} />
      ) : null}
    </Stack>
  );
}
