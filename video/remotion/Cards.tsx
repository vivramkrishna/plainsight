// Full-screen cards: title, stat, list, scoreboard, result and end cards. Dark, centred, gently animated.
import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { CardSpec } from '../edit/types';
import { C, fontFamily } from './theme';

const useIn = (delay = 0) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - delay, fps, config: { damping: 200 }, durationInFrames: 18 });
  return { opacity: s, transform: `translateY(${interpolate(s, [0, 1], [24, 0])}px)` };
};

const Backdrop: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AbsoluteFill style={{ background: `radial-gradient(1200px 700px at 30% 20%, #16213A 0%, ${C.bg} 60%)`, fontFamily, color: C.text, justifyContent: 'center', padding: '0 160px' }}>
    <div style={{ position: 'absolute', left: 160, top: 120, width: 64, height: 6, borderRadius: 3, background: C.accent }} />
    {children}
  </AbsoluteFill>
);

const Mark: React.FC = () => (
  <div style={{ position: 'absolute', right: 120, top: 100, display: 'flex', alignItems: 'center', gap: 14, color: C.sub, fontSize: 26, fontWeight: 600 }}>
    <svg width="34" height="34" viewBox="0 0 34 34"><circle cx="17" cy="17" r="15" fill="none" stroke={C.accent} strokeWidth="3" /><circle cx="17" cy="17" r="6" fill={C.accent} /></svg>
    Plainsight
  </div>
);

const TONE = { bad: C.bad, warn: C.warn, good: C.good, neutral: C.sub };

export const Card: React.FC<{ spec: CardSpec }> = ({ spec }) => {
  const a = useIn(0), b = useIn(6), c = useIn(12);
  switch (spec.kind) {
    case 'title':
      return (
        <Backdrop>
          {spec.kicker ? <div style={{ ...a, fontSize: 30, color: C.accent, fontWeight: 600, letterSpacing: 1, marginBottom: 24, textTransform: 'uppercase' }}>{spec.kicker}</div> : null}
          <div style={{ ...b, fontSize: 104, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2 }}>{spec.title}</div>
          {spec.subtitle ? <div style={{ ...c, fontSize: 42, color: C.sub, marginTop: 32, maxWidth: 1400, lineHeight: 1.3 }}>{spec.subtitle}</div> : null}
          <Mark />
        </Backdrop>
      );
    case 'stat':
      return (
        <Backdrop>
          <div style={{ ...a, fontSize: 200, fontWeight: 800, color: C.accent, letterSpacing: -4, lineHeight: 1 }}>{spec.big}</div>
          <div style={{ ...b, fontSize: 56, fontWeight: 700, marginTop: 28, maxWidth: 1500, lineHeight: 1.2 }}>{spec.label}</div>
          {spec.sub ? <div style={{ ...c, fontSize: 34, color: C.sub, marginTop: 28 }}>{spec.sub}</div> : null}
          <Mark />
        </Backdrop>
      );
    case 'list':
      return (
        <Backdrop>
          <div style={{ ...a, fontSize: 72, fontWeight: 800, marginBottom: 44 }}>{spec.title}</div>
          {spec.items.map((it, i) => (
            <ListItem key={i} i={i} text={it} />
          ))}
          <Mark />
        </Backdrop>
      );
    case 'scoreboard':
      return (
        <Backdrop>
          <div style={{ ...a, fontSize: 64, fontWeight: 800, marginBottom: 48 }}>{spec.title}</div>
          <div style={{ display: 'flex', gap: 36 }}>
            {spec.rows.map((r, i) => (
              <ScoreTile key={i} i={i} label={r.label} value={r.value} color={TONE[r.tone]} />
            ))}
          </div>
          <Mark />
        </Backdrop>
      );
    case 'result': {
      const color = spec.verdict === 'Fooled' ? C.bad : spec.verdict === 'Partly fooled' ? C.warn : C.good;
      return (
        <Backdrop>
          <div style={{ ...a, display: 'inline-flex', alignSelf: 'flex-start', padding: '14px 30px', borderRadius: 14, background: color, color: '#111', fontSize: 52, fontWeight: 800 }}>{spec.verdict}</div>
          <div style={{ ...b, fontSize: 54, fontWeight: 600, marginTop: 40, maxWidth: 1500, lineHeight: 1.25 }}>{spec.text}</div>
          <Mark />
        </Backdrop>
      );
    }
    case 'end':
      return (
        <Backdrop>
          <div style={{ ...a, fontSize: 96, fontWeight: 800, letterSpacing: -2 }}>{spec.title}</div>
          <div style={{ ...b, marginTop: 44, display: 'flex', flexDirection: 'column', gap: 22 }}>
            {spec.lines.map((l, i) => (
              <div key={i} style={{ fontSize: 40, color: i === 0 ? C.accent : C.sub, fontWeight: i === 0 ? 700 : 500 }}>{l}</div>
            ))}
          </div>
          <Mark />
        </Backdrop>
      );
  }
};

const ListItem: React.FC<{ i: number; text: string }> = ({ i, text }) => {
  const s = useIn(8 + i * 7);
  return (
    <div style={{ ...s, display: 'flex', alignItems: 'baseline', gap: 26, fontSize: 46, marginBottom: 26, lineHeight: 1.25 }}>
      <span style={{ color: C.accent, fontWeight: 800, minWidth: 40 }}>{i + 1}</span>
      <span>{text}</span>
    </div>
  );
};

const ScoreTile: React.FC<{ i: number; label: string; value: string; color: string }> = ({ i, label, value, color }) => {
  const s = useIn(8 + i * 8);
  return (
    <div style={{ ...s, flex: 1, background: C.panel, border: `2px solid ${C.line}`, borderRadius: 24, padding: '40px 36px' }}>
      <div style={{ fontSize: 120, fontWeight: 800, color, lineHeight: 1 }}>{value}</div>
      <div style={{ fontSize: 36, color: C.sub, marginTop: 18 }}>{label}</div>
    </div>
  );
};
