// YouTube / README thumbnail: the hero illustration (generated with ChatGPT, no text in it) plus the title.
import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { C, fontFamily } from './theme';

export const Thumbnail: React.FC = () => (
  <AbsoluteFill style={{ fontFamily, color: C.text }}>
    <Img src={staticFile('hero.jpg')} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
    <AbsoluteFill style={{ background: 'linear-gradient(90deg, rgba(5,10,30,.92) 0%, rgba(5,10,30,.75) 38%, rgba(5,10,30,0) 62%)' }} />
    <div style={{ position: 'absolute', left: 120, top: 250, width: 900 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 22, fontSize: 40, fontWeight: 700, color: C.accent, letterSpacing: 1 }}>
        <svg width="54" height="54" viewBox="0 0 34 34"><circle cx="17" cy="17" r="15" fill="none" stroke={C.accent} strokeWidth="3" /><circle cx="17" cy="17" r="6" fill={C.accent} /></svg>
        PLAINSIGHT
      </div>
      <div style={{ fontSize: 112, fontWeight: 800, lineHeight: 1.02, marginTop: 34 }}>
        AI reads what<br />you <span style={{ color: '#FFB547' }}>can't see.</span>
      </div>
      <div style={{ fontSize: 40, fontWeight: 500, color: C.sub, marginTop: 40, lineHeight: 1.3 }}>
        Hidden text in Confluence and Jira,<br />found before Rovo reads it.
      </div>
    </div>
  </AbsoluteFill>
);
