// Atlassian Marketplace listing images (docs/submission/MARKETPLACE.md): logo 144×144, banner 1120×548, and
// highlight / extra screenshots 1840×900 (app screenshots in a rounded frame, as in the videos).
import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { C, fontFamily } from './theme';

const Mark: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 34 34">
    <circle cx="17" cy="17" r="13.5" fill="none" stroke={C.accent} strokeWidth="3.4" />
    <circle cx="17" cy="17" r="5.6" fill="#FFB547" />
  </svg>
);

const backdrop = 'radial-gradient(ellipse at 30% 0%, #1b2a55 0%, #0b1226 55%, #070b18 100%)';

export const ListingLogo: React.FC = () => (
  <AbsoluteFill style={{ background: 'transparent', alignItems: 'center', justifyContent: 'center' }}>
    <div style={{ width: 132, height: 132, borderRadius: 30, background: backdrop, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <Mark size={96} />
    </div>
  </AbsoluteFill>
);

export const ListingBanner: React.FC = () => (
  <AbsoluteFill style={{ fontFamily, color: C.text, background: backdrop }}>
    <Img src={staticFile('hero.jpg')} style={{ position: 'absolute', right: -40, top: 0, height: '100%', opacity: 0.85, maskImage: 'linear-gradient(90deg, transparent 0%, black 45%)', WebkitMaskImage: 'linear-gradient(90deg, transparent 0%, black 45%)' }} />
    <div style={{ position: 'absolute', left: 70, top: 120, width: 640 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 26, fontWeight: 700, color: C.accent, letterSpacing: 1 }}>
        <Mark size={36} />PLAINSIGHT
      </div>
      <div style={{ fontSize: 62, fontWeight: 800, lineHeight: 1.04, marginTop: 26 }}>
        AI reads what<br />you <span style={{ color: '#FFB547' }}>can't see.</span>
      </div>
      <div style={{ fontSize: 26, fontWeight: 500, color: C.sub, marginTop: 26, lineHeight: 1.35 }}>
        Find hidden text in Confluence<br />before AI assistants use it.
      </div>
    </div>
  </AbsoluteFill>
);

export const ListingShot: React.FC<{ image: string }> = ({ image }) => (
  <AbsoluteFill style={{ background: backdrop, alignItems: 'center', justifyContent: 'center' }}>
    <div style={{ width: 1720, borderRadius: 22, overflow: 'hidden', boxShadow: '0 30px 80px rgba(0,0,0,.55), 0 0 0 1px rgba(255,255,255,.08)' }}>
      <Img src={staticFile(`listing/${image}.png`)} style={{ width: 1720, display: 'block' }} />
    </div>
  </AbsoluteFill>
);
