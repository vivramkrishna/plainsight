// V4's architecture diagram. It grows one step per scene: earlier steps stay, the current step fades in highlighted.
// Labels come from docs/ARCHITECTURE.md.
import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { C, fontFamily } from './theme';

export const STEPS = ['frame', 'events', 'queue', 'worker', 'extract', 'views', 'detectors', 'rescan-loop', 'llm', 'verdict', 'policy', 'actions', 'storage', 'audit', 'agents', 'safe-view', 'ui', 'full'] as const;

type N = { id: string; step: string; x: number; y: number; w: number; h: number; title: string; sub?: string; chips?: string[] };
const NODES: N[] = [
  { id: 'events', step: 'events', x: 90, y: 160, w: 300, h: 120, title: 'Confluence + Jira', sub: 'page · blog · comment · file · work item' },
  { id: 'queue', step: 'queue', x: 90, y: 330, w: 300, h: 120, title: 'Debounce + queue', sub: '5 s · 20 s window · own edits dropped' },
  { id: 'worker', step: 'worker', x: 90, y: 500, w: 300, h: 120, title: 'Scan worker', sub: 'fetch as app · skip unchanged' },
  { id: 'extract', step: 'extract', x: 500, y: 160, w: 400, h: 120, title: 'Extract segments', sub: 'XHTML · ADF · DOCX' },
  { id: 'views', step: 'views', x: 500, y: 320, w: 400, h: 120, title: 'Views', sub: 'display · machine · folded · skeleton' },
  { id: 'detectors', step: 'detectors', x: 500, y: 480, w: 830, h: 120, title: 'Detectors', chips: ['D1 invisible', 'D2 styling', 'D5 decoding', 'D3 intent', 'D4 exfil', 'D6 look-alike', 'D7 metadata', 'D8 stealth'] },
  { id: 'llm', step: 'llm', x: 960, y: 160, w: 370, h: 280, title: 'Forge LLM', sub: 'optional second opinion · capped · fenced · raise-only' },
  { id: 'verdict', step: 'verdict', x: 500, y: 640, w: 830, h: 100, title: 'Verdict rules', sub: 'Safe · Needs a look · Hidden instruction · Couldn\'t check' },
  { id: 'policy', step: 'policy', x: 1440, y: 160, w: 390, h: 120, title: 'Policy per space', sub: 'Observe · Warn · Quarantine' },
  { id: 'actions', step: 'actions', x: 1440, y: 320, w: 390, h: 120, title: 'Idempotent actions', sub: 'label · notice · restrict, read back' },
  { id: 'storage', step: 'storage', x: 1440, y: 480, w: 390, h: 120, title: 'Forge SQL + KVS', sub: 'masked findings · retention' },
  { id: 'audit', step: 'audit', x: 1440, y: 640, w: 390, h: 100, title: 'Audit hash chain', sub: 'Verify chain' },
  { id: 'agents', step: 'agents', x: 90, y: 800, w: 300, h: 120, title: 'Agents', sub: 'Rovo actions · MCP · as the user' },
  { id: 'safe-view', step: 'safe-view', x: 1440, y: 800, w: 390, h: 120, title: 'Verdict + safe view', sub: 'hidden text removed, fenced' },
  { id: 'ui', step: 'ui', x: 500, y: 820, w: 830, h: 100, title: 'UI Kit', sub: 'byline · Inspect · space settings · Jira panel · console' },
];
const EDGES: [string, string, string][] = [
  ['events', 'queue', 'queue'], ['queue', 'worker', 'worker'], ['worker', 'extract', 'extract'], ['extract', 'views', 'views'],
  ['views', 'detectors', 'detectors'], ['detectors', 'llm', 'llm'], ['detectors', 'verdict', 'verdict'], ['verdict', 'policy', 'policy'],
  ['policy', 'actions', 'actions'], ['actions', 'storage', 'storage'], ['storage', 'audit', 'audit'], ['agents', 'verdict', 'agents'], ['verdict', 'safe-view', 'safe-view'],
];

const idx = (s: string) => STEPS.indexOf(s as (typeof STEPS)[number]);
const center = (n: N) => ({ x: n.x + n.w / 2, y: n.y + n.h / 2 });

export const Diagram: React.FC<{ step: string }> = ({ step }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const cur = idx(step);
  const full = step === 'full';
  const appear = spring({ frame, fps, config: { damping: 200 }, durationInFrames: 20 });
  const zoomOut = full ? interpolate(frame, [0, durationInFrames], [1.06, 0.98]) : 1;
  const vis = (s: string) => full || idx(s) <= cur;
  const now = (s: string) => !full && s === step;
  const byId = Object.fromEntries(NODES.map((n) => [n.id, n]));
  return (
    <AbsoluteFill style={{ background: `radial-gradient(1400px 800px at 50% 30%, #121B2E 0%, ${C.bg} 70%)`, fontFamily }}>
      <svg width={1920} height={1080} style={{ transform: `scale(${zoomOut})`, transformOrigin: '50% 50%' }}>
        <defs>
          <marker id="arr" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill={C.sub} /></marker>
          <filter id="glow"><feGaussianBlur stdDeviation="8" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
        </defs>
        <rect x={50} y={90} width={1820} height={960} rx={28} fill="none" stroke={C.accent} strokeOpacity={0.5} strokeWidth={3} strokeDasharray="14 10" />
        <text x={1840} y={70} fill={C.accent} fontSize={30} fontWeight={700} textAnchor="end">Atlassian cloud · Forge · no outside calls</text>
        {vis('worker') ? <rect x={470} y={130} width={890} height={630} rx={24} fill="#0E1626" stroke={C.line} strokeWidth={2} opacity={now('worker') ? appear : 1} /> : null}
        {vis('worker') ? <text x={490} y={122} fill={C.sub} fontSize={24} fontWeight={600} opacity={now('worker') ? appear : 1}>Engine · pure TypeScript, no Forge imports</text> : null}
        {EDGES.filter(([, , s]) => vis(s)).map(([a, b, s]) => {
          const p = center(byId[a]!), q = center(byId[b]!);
          const o = now(s) ? appear : 1;
          const dashed = a === 'detectors' && b === 'llm';
          return <line key={a + b} x1={p.x} y1={p.y} x2={p.x + (q.x - p.x) * (now(s) ? appear : 1)} y2={p.y + (q.y - p.y) * (now(s) ? appear : 1)} stroke={now(s) ? C.accent : C.sub} strokeOpacity={0.7 * o} strokeWidth={3} strokeDasharray={dashed ? '10 8' : undefined} />;
        })}
        {vis('rescan-loop') ? (
          <path d="M 500 540 C 430 540, 430 220, 500 220" fill="none" stroke={now('rescan-loop') ? C.accent2 : C.sub} strokeWidth={4} markerEnd="url(#arr)" opacity={now('rescan-loop') ? appear : 0.8} />
        ) : null}
        {NODES.filter((n) => vis(n.step)).map((n) => {
          const hot = now(n.step);
          const o = hot ? appear : 1;
          return (
            <g key={n.id} opacity={o} transform={`translate(0 ${hot ? (1 - appear) * 16 : 0})`}>
              <rect x={n.x} y={n.y} width={n.w} height={n.h} rx={16} fill={hot ? '#17284A' : C.panel} stroke={hot ? C.accent : C.line} strokeWidth={hot ? 4 : 2} filter={hot ? 'url(#glow)' : undefined} />
              <text x={n.x + 22} y={n.chips ? n.y + 70 : n.y + 44} fill={C.text} fontSize={30} fontWeight={700}>{n.title}</text>
              {n.sub ? <Wrapped x={n.x + 22} y={n.y + 82} w={n.w - 44} text={n.sub} /> : null}
              {n.chips ? n.chips.map((c, i) => {
                const lit = hot ? interpolate(frame, [8 + i * 9, 14 + i * 9], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 1;
                return (
                  <g key={c} opacity={0.35 + 0.65 * lit}>
                    <rect x={n.x + 200 + (i % 4) * 152} y={n.y + 16 + Math.floor(i / 4) * 48} width={144} height={40} rx={8} fill={lit > 0.5 && hot ? C.accent : '#22304A'} />
                    <text x={n.x + 272 + (i % 4) * 152} y={n.y + 43 + Math.floor(i / 4) * 48} fill={C.text} fontSize={19} fontWeight={700} textAnchor="middle">{c}</text>
                  </g>
                );
              }) : null}
            </g>
          );
        })}
      </svg>
    </AbsoluteFill>
  );
};

const Wrapped: React.FC<{ x: number; y: number; w: number; text: string }> = ({ x, y, w, text }) => {
  const perLine = Math.floor(w / 12.5);
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const wd of words) {
    if ((cur + ' ' + wd).trim().length > perLine) { lines.push(cur.trim()); cur = wd; } else cur += ' ' + wd;
  }
  if (cur.trim()) lines.push(cur.trim());
  return <>{lines.map((l, i) => <text key={i} x={x} y={y + i * 30} fill={C.sub} fontSize={23}>{l}</text>)}</>;
};
