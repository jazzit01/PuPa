import { createContext, useCallback, useRef } from 'react';
import { View } from 'react-native';

type Measure = (top: number, height: number) => void;
export const FeedViewport = createContext<((measure: Measure) => () => void) | null>(null);

export function useFeedViewport() {
  const viewport = useRef<View>(null);
  const listeners = useRef(new Set<Measure>());
  const scheduled = useRef(false);
  const measure = useCallback(() => {
    if (scheduled.current || !listeners.current.size) return;
    scheduled.current = true;
    requestAnimationFrame(() => {
      scheduled.current = false;
      viewport.current?.measureInWindow((_x, top, _width, height) => {
        listeners.current.forEach(listener => listener(top, height));
      });
    });
  }, []);
  const subscribe = useCallback((listener: Measure) => {
    listeners.current.add(listener);
    measure();
    return () => { listeners.current.delete(listener); };
  }, [measure]);
  return { viewport, measure, subscribe };
}
