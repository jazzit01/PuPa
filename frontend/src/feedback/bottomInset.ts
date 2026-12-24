/**
 * Height of whatever bar (the tab bar) currently covers the bottom of the screen, as measured on
 * layout. Lets the feedback stack sit above it on any device instead of guessing a fixed size.
 */
type Listener = (height: number) => void;
let height = 0;
const listeners = new Set<Listener>();

export function setBottomBarHeight(next: number) {
  const rounded = Math.max(0, Math.round(next));
  if (rounded === height) return;
  height = rounded;
  listeners.forEach((listener) => listener(height));
}

export function getBottomBarHeight() {
  return height;
}

export function subscribeBottomBar(listener: Listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
