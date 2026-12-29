// A fixed composition. User text stays in React text nodes. Media can only
// come from the files staged by the host in this render's public folder.
import React from 'react';
import {
  AbsoluteFill, Composition, OffthreadVideo, Sequence, registerRoot, staticFile,
  useCurrentFrame, useVideoConfig,
} from 'remotion';

const sans = '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
const serif = '"Songti SC", "STSong", "Noto Serif CJK SC", "SimSun", serif';
const defaults = {
  width: 1280, height: 720, fps: 24, frames: 96, trimFrames: 0,
  mute: false, title: '', subtitle: '', style: 'cinema', overlays: [], clips: [],
};

const cleanText = value => typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ') : '';
const colorOf = (color, fallback) => typeof color === 'string' && /^#[\da-f]{6}$/i.test(color) ? color : fallback;
const laneOf = cue => Number.isInteger(cue.lane) ? Math.min(4, Math.max(0, cue.lane)) : 0;
const unit = x => Math.max(0, Math.min(1, x));
const ease = x => 1 - Math.pow(1 - unit(x), 3);

// Estimate in em, then let Chromium balance actual lines (including CJK).
// Narrow portrait canvases get extra lines instead of clipping either edge.
function fittedSize(text, target, width, lines, tracking = 0) {
  let length = 0;
  for (const ch of text) length += (/[\x20-\x7e]/.test(ch) ? 0.62 : 1.04) + tracking;
  return Math.min(target, width * lines / Math.max(1, length + lines - 1));
}

// Only change the arriving layer. Fading both layers at once would partially
// expose the black background in the middle of an ordinary dissolve.
function MontageClip({ clip, index, previous }) {
  const local = useCurrentFrame();
  const overlap = previous ? Math.max(0, Math.min(clip.overlap || 0, clip.frames,
    previous.from + previous.frames - clip.from)) : 0;
  const phase = overlap > 0 ? unit((local + 1) / overlap) : 1;
  const layer = {};
  let opacity = 1;
  if (phase < 1 && clip.transition === 'dissolve') {
    layer.opacity = phase;
  } else if (phase < 1 && clip.transition === 'fade') {
    // First cover the outgoing image with black, then reveal the new image.
    layer.backgroundColor = '#000';
    layer.opacity = unit(phase * 2);
    opacity = unit(phase * 2 - 1);
  } else if (phase < 1 && clip.transition === 'wipe') {
    // Let both edges of the feather travel fully beyond the frame.
    const edge = phase * phase * (3 - 2 * phase) * 112 - 6;
    layer.maskImage = 'linear-gradient(to right, #000 ' + (edge - 6) + '%, transparent ' + (edge + 6) + '%)';
  }
  // Remotion 4 applies playbackRate after the trim offset. The source time
  // is (trimFrames + local * speed) / fps. Sequence sets the output length.
  return <AbsoluteFill style={layer}>
    <OffthreadVideo src={staticFile('clip-' + index + '.mp4')} muted
      trimBefore={clip.trimFrames ?? 0} playbackRate={clip.speed ?? 1}
      style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center', opacity }} />
  </AbsoluteFill>;
}

function CanvasPost({ trimFrames, mute, title, subtitle, style, overlays, clips }) {
  const frame = useCurrentFrame();
  const { width, height, fps, durationInFrames } = useVideoConfig();
  const scale = Math.min(width, height) / 720;
  const portrait = height > width;
  const cinema = style === 'cinema';
  const pop = style === 'pop';
  const montage = Array.isArray(clips) && clips.length > 0;
  const accent = pop ? '#FFE478' : '#FFFFFF';
  const shadow = '0 ' + 2 * scale + 'px ' + 7 * scale + 'px rgba(0, 10, 30, .66)';
  const heading = cleanText(title);
  const subheading = cleanText(subtitle);
  const introFrames = Math.min(durationInFrames, Math.round(fps * 2.6),
    Math.max(Math.round(fps * 1.45), Math.round(durationInFrames * .48)));
  const titleWidth = width * (portrait ? .87 : width === height ? .74 : .43);
  const tracking = cinema ? .105 : pop ? .012 : .04;
  const cues = Array.isArray(overlays) ? overlays : [];
  const active = cues.filter(cue => cue && cleanText(cue.text) && Number.isFinite(cue.start) &&
    Number.isFinite(cue.end) && frame >= cue.start * fps && frame < cue.end * fps);
  const captions = active.filter(cue => cue.type === 'caption').sort((a, b) => laneOf(a) - laneOf(b));
  const labels = active.filter(cue => cue.type === 'label').sort((a, b) => laneOf(a) - laneOf(b));
  // Reserve positions across a shot to avoid moving the title or tracks
  // when another cue appears or disappears.
  const withCaptions = cues.some(cue => cue?.type === 'caption' && cue.start * fps < introFrames);
  const withLabels = cues.some(cue => cue?.type === 'label');
  const fadeIn = ease((frame + 1) / Math.max(1, Math.min(fps * .35, introFrames * .3)));
  const fadeOut = ease((introFrames - frame) / Math.max(1, Math.min(fps * .42, introFrames * .3)));
  const tagStyle = {
    lineHeight: 1.42, padding: '.15em .53em', borderRadius: pop ? '.48em' : '.23em',
    fontWeight: pop ? 800 : 550, backgroundColor: pop ? 'rgba(12,16,40,.88)' : 'rgba(6,15,31,.60)',
    maxWidth: '100%', boxSizing: 'border-box', overflowWrap: 'anywhere', textWrap: 'balance',
  };

  return <AbsoluteFill style={{ backgroundColor: '#000', color: '#fff', fontFamily: sans, overflow: 'hidden' }}>
    {montage ? clips.map((clip, index) => (
      <Sequence key={index} layout="none" from={clip.from} durationInFrames={clip.frames}>
        <MontageClip index={index} clip={clip} previous={clips[index - 1]} />
      </Sequence>
    )) : (
      <OffthreadVideo src={staticFile('input.mp4')} trimBefore={trimFrames} muted={mute === true}
        style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
    )}

    {(heading || subheading) && frame < introFrames && (
      <div style={{
        position: 'absolute', left: '6.5%', bottom: withCaptions ? '21%' : '10%',
        width: titleWidth, opacity: fadeIn * fadeOut, textShadow: shadow,
        transform: 'translateY(' + (1 - fadeIn) * 12 * scale + 'px)',
        overflowWrap: 'anywhere', textWrap: 'balance',
      }}>
        {heading && <div style={{
          fontFamily: cinema ? serif : sans, fontWeight: cinema ? 600 : pop ? 850 : 650,
          fontSize: fittedSize(heading, (pop ? 61 : 54) * scale, titleWidth, 2, tracking),
          lineHeight: 1.19, letterSpacing: tracking + 'em', color: accent,
        }}>{heading}</div>}
        {subheading && <div style={{
          fontSize: fittedSize(subheading, 24 * scale, titleWidth, 2, .06),
          marginTop: heading ? 9 * scale : 0, letterSpacing: '.055em',
          lineHeight: 1.42, fontWeight: 500,
        }}>{subheading}</div>}
      </div>
    )}

    <div style={{
      position: 'absolute', top: '5.5%', right: '5.5%', width: '74%', display: 'flex',
      flexDirection: 'column', alignItems: 'flex-end', gap: scale * 6,
    }}>
      {labels.map((cue, index) => <div key={index} style={{
        ...tagStyle, color: colorOf(cue.color, accent),
        fontSize: fittedSize(cleanText(cue.text), 23 * scale, width * .68, 2),
      }}>{cleanText(cue.text)}</div>)}
    </div>

    {active.filter(cue => cue.type === 'danmaku').map((cue, index) => {
      const first = Math.ceil(cue.start * fps);
      const count = Math.max(1, Math.ceil(cue.end * fps) - first);
      const progress = (frame - first + .5) / count;
      // Move by the whole picture width plus the text's own rendered width.
      // The travel distance is independent of browser measurements or fonts.
      return <div key={index} style={{
        position: 'absolute', whiteSpace: 'nowrap', width: 'max-content',
        top: height * (withLabels ? .139 : .055) + laneOf(cue) * scale * 43,
        left: width * (1 - progress), transform: 'translateX(-' + progress * 100 + '%)',
        fontSize: (pop ? 31 : 28) * scale, lineHeight: 1.25, fontWeight: pop ? 800 : 600,
        textShadow: shadow, color: colorOf(cue.color, accent), WebkitTextStroke: scale * .5 + 'px rgba(0,0,0,.30)',
      }}>{cleanText(cue.text)}</div>;
    })}

    <div style={{
      position: 'absolute', left: '6%', width: '88%', bottom: '6.5%',
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: scale * 6,
    }}>
      {captions.map((cue, index) => <div key={index} style={{
        ...tagStyle, textAlign: 'center', color: colorOf(cue.color, '#FFFFFF'),
        fontSize: fittedSize(cleanText(cue.text), (pop ? 36 : 32) * scale, width * .81, 2),
      }}>{cleanText(cue.text)}</div>)}
    </div>
  </AbsoluteFill>;
}

function Root() {
  return <Composition id="CanvasPost" component={CanvasPost} defaultProps={defaults}
    calculateMetadata={({ props }) => ({
      width: props.width, height: props.height, fps: props.fps, durationInFrames: props.frames,
    })} />;
}

registerRoot(Root);
