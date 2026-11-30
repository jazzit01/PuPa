export function visibleFraction(top: number, height: number, viewportTop: number, viewportHeight: number) {
  if (height <= 0 || viewportHeight <= 0) return 0;
  return Math.max(0, Math.min(top + height, viewportTop + viewportHeight) - Math.max(top, viewportTop)) / height;
}

export function isMicroClip(duration: number) {
  return Number.isFinite(duration) && duration > 0 && duration <= 15;
}
