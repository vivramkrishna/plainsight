// Five compositions, each sized from its timeline JSON (built by edit/build.ts).
import React from 'react';
import { Composition, staticFile } from 'remotion';
import type { Timeline } from '../edit/types';
import { VideoFromTimeline } from './Video';
import { Thumbnail, type ThumbnailProps } from './Thumbnail';
import { ListingBanner, ListingLogo, ListingShot } from './Listing';

const EMPTY: Timeline = { video: '', title: '', fps: 30, width: 1920, height: 1080, duration: 1, scenes: [] };
const VIDEOS = ['v1', 'v2', 'v3', 'v4', 'v5'];

export const RemotionRoot: React.FC = () => (
  <>
    {VIDEOS.map((v) => (
      <Composition
        key={v}
        id={v.toUpperCase()}
        component={({ timeline }: { timeline: Timeline }) => <VideoFromTimeline timeline={timeline} />}
        width={1920}
        height={1080}
        fps={30}
        durationInFrames={30}
        defaultProps={{ timeline: EMPTY }}
        calculateMetadata={async () => {
          const timeline: Timeline = await fetch(staticFile(`timeline/${v}.json`)).then((r) => r.json());
          return { durationInFrames: Math.max(1, Math.round(timeline.duration * timeline.fps)), props: { timeline } };
        }}
      />
    ))}
    <Composition id="Thumbnail" component={Thumbnail} width={1920} height={1080} fps={30} durationInFrames={1} defaultProps={{} as ThumbnailProps} />
    <Composition id="ListingLogo" component={ListingLogo} width={144} height={144} fps={30} durationInFrames={1} />
    <Composition id="ListingBanner" component={ListingBanner} width={1120} height={548} fps={30} durationInFrames={1} />
    <Composition id="ListingHero" component={ListingBanner} width={960} height={600} fps={30} durationInFrames={1} />
    <Composition id="ListingShot" component={ListingShot} width={1840} height={900} fps={30} durationInFrames={1} defaultProps={{ image: '1-byline' }} />
  </>
);
