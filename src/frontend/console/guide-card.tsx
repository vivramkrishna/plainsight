// Overview card: "Try Plainsight in 3 minutes". Step logic and wording live in ./guide.ts (tested).
import React, { useState } from 'react';
import { Badge, Box, Button, Code, Heading, Inline, Link, Lozenge, ProgressBar, Stack, Strong, Text, xcss } from '@forge/react';
import { guideSteps, GUARD_PROMPT, type GuideStep } from './guide';
import type { OverviewView } from '../../forge/resolvers/contract';

const CARD = xcss({ borderRadius: 'radius.large', borderWidth: 'border.width', borderStyle: 'solid', borderColor: 'color.border.discovery', boxShadow: 'elevation.shadow.raised' });
const DOT = { done: 'added', ready: 'primary', waiting: 'default' } as const;

const Dot = ({ s }: { s: GuideStep }) => <Badge appearance={DOT[s.state]}>{s.state === 'done' ? '✓' : String(s.n)}</Badge>;

export function GuideCard({ o, onSeed, onLiveCheck }: { o: OverviewView; onSeed: () => Promise<void>; onLiveCheck: () => Promise<void> }) {
  const steps = guideSteps(o);
  const finished = steps[0]!.state === 'done' && steps[3]!.state === 'done';
  const [open, setOpen] = useState(!finished);
  const [busy, setBusy] = useState<number | undefined>();
  const run = async (n: number, f: () => Promise<void>) => {
    setBusy(n);
    try { await f(); } finally { setBusy(undefined); }
  };
  if (!open) return <Inline><Button appearance="subtle" onClick={() => setOpen(true)}>Show the 3-minute guide</Button></Inline>;
  const seeding = o.seed && (o.seed.status === 'queued' || o.seed.status === 'running');
  return (
    <Box padding="space.300" backgroundColor="elevation.surface.raised" xcss={CARD}>
      <Stack space="space.250">
        <Stack space="space.075">
          <Inline spread="space-between" alignBlock="center">
            <Heading size="medium">Try Plainsight in 3 minutes</Heading>
            {finished ? <Button appearance="subtle" onClick={() => setOpen(false)}>Hide guide</Button> : null}
          </Inline>
          <Text>Plainsight finds text that people can't see but AI assistants read, and stops it from steering answers.</Text>
        </Stack>
        {steps.map((s) => (
          <Inline key={s.n} space="space.150" alignBlock="start">
            <Dot s={s} />
            <Stack space="space.075">
              <Inline space="space.100" alignBlock="center">
                <Strong>{s.title}</Strong>
                {s.state === 'done' ? <Lozenge appearance="success">Done</Lozenge> : null}
              </Inline>
              <Text color={s.state === 'waiting' ? 'color.text.subtlest' : 'color.text.subtle'}>{s.detail}</Text>
              {s.n === 1 && seeding ? (
                <ProgressBar value={o.seed!.total ? o.seed!.created / o.seed!.total : 0} isIndeterminate={o.seed!.status === 'queued'} ariaLabel="Demo loading progress" />
              ) : null}
              {s.n === 1 && s.state === 'ready' ? (
                <Inline><Button appearance="primary" isDisabled={busy === 1} onClick={() => run(1, onSeed)}>Load demo space</Button></Inline>
              ) : null}
              {s.link ? <Link href={s.link.href} openNewTab>{s.link.text}</Link> : null}
              {s.n === 3 && s.state !== 'waiting' ? <Code>{GUARD_PROMPT}</Code> : null}
              {s.n === 4 && s.state !== 'waiting' ? (
                <Inline><Button appearance={s.state === 'done' ? 'default' : 'primary'} isDisabled={busy === 4} onClick={() => run(4, onLiveCheck)}>{s.state === 'done' ? 'Run it again' : 'Run live check'}</Button></Inline>
              ) : null}
            </Stack>
          </Inline>
        ))}
      </Stack>
    </Box>
  );
}
