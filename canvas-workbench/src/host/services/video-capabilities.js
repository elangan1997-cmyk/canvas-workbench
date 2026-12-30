// Generation options are derived from the actual model ID, never the editable
// display name. Limit generic gateways to the formats our video adapter sends.
export const videoResolutions = ['480p', '720p', '1080p', '4k'];
const range = (first, last) => Array.from({length:last - first + 1}, (_, i) => first + i);

function options(resolutions, durations, capabilitySource, seconds = 5) {
  return { resolutions, durations, capabilitySource,
    defaultResolution: resolutions.includes('720p') ? '720p' : resolutions[0],
    defaultDuration: durations.includes(seconds) ? seconds : durations[0] };
}

export function videoCapabilities(protocol, model) {
  const id = model.toLowerCase().split('/').pop().replace(/[_.]/g, '-');
  // https://docs.volcengine.com/docs/ark/create-video-generation-task-api?lang=zh
  const seed = /(?:^|-)seedance-?2-?([056])(?:-(fast|mini|flash))?(?:-\d{6,8})?$/.exec(id);
  if (seed) {
    const [, version, variant] = seed;
    const sizes = version === '6'
      ? variant === 'flash' ? videoResolutions.slice(0,3) : videoResolutions.slice(1)
      : variant ? videoResolutions.slice(0,2) : [...videoResolutions];
    return options(sizes, range(4, version === '0' ? 15 : 30), 'model');
  }
  if (/(?:^|-)seedance-?1-?5-pro(?:-\d{6,8})?$/.test(id))
    return options(videoResolutions.slice(0,3), range(4,12), 'model');
  if (/(?:^|-)seedance-?1-?0-pro(?:-fast)?(?:-\d{6,8})?$/.test(id))
    return options(videoResolutions.slice(0,3), range(2,12), 'model');
  if (protocol === 'openai' && /^sora-2(?:-pro)?(?:-\d{4}-\d{2}-\d{2})?$/.test(id))
    return options(id.startsWith('sora-2-pro') ? ['720p','1080p'] : ['720p'], [4,8,12], 'model');
  return protocol === 'ark'
    ? options(videoResolutions.slice(0,3), range(4,15), 'fallback')
    : options(['720p'], [4,8,12], 'fallback');
}

// Optional extensions from a compatible /models list. Only a matching entry
// with explicit options is authoritative. Never copy provider strings or URLs.
export function listedVideoCapabilities(items, model) {
  const entry = items.find(m => m && typeof m === 'object' && (m.id ?? m.model) === model);
  if (!entry) return;
  const data = entry.capabilities?.video ?? entry.capabilities ?? entry;
  const sizes = data.resolutions ?? data.supported_resolutions;
  const times = data.durations ?? data.supported_durations ?? data.seconds;
  if (!Array.isArray(sizes) || !Array.isArray(times)) return;
  const labels = sizes.filter(s => typeof s === 'string').map(s => s.toLowerCase());
  const resolutions = videoResolutions.filter(r => labels.includes(r));
  const durations = range(1,30).filter(n => times.includes(n) || times.includes(String(n)));
  if (resolutions.length && durations.length) return options(resolutions, durations, 'gateway');
}
