// Injected as a standalone function in the local Excalidraw bitmap cache. Keep
// the actual zoom, scene files, coordinates and the separate export path intact.
export function psdPreviewScale(element, zoom, dpr) {
  if (element.type !== 'image' || !element.customData || element.customData.dshSourceKind !== 'psd') return zoom;
  const size = Math.max(element.width, element.height);
  if (!(size > 0 && zoom.value > 0)) return zoom;
  // A 240px PSD card can share a single sharp raster from overview through
  // 150%. Bound the minimum on large boards and high-DPI displays. Only one
  // cached bitmap is retained per element, just as before.
  const base = Math.min(1.5, 384 / size, 768 / (size * dpr));
  const steps = Math.max(0, Math.ceil(2 * Math.log2(zoom.value / base)));
  const level = base * Math.pow(2, steps / 2);
  if (level * size * dpr > 1536 || level <= zoom.value) return zoom;
  return { value: level };
}
