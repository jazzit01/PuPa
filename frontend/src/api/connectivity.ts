/**
 * Tiny reachability store fed by real API traffic: any HTTP response means the server is reachable,
 * a request that gets no response at all means it is not. No extra native module or polling is
 * needed; the existing badge refresh and normal screen use act as probes.
 */
type Listener = (online: boolean) => void;
let online = true;
let failures = 0;
const listeners = new Set<Listener>();

/** Two consecutive unreachable requests before we tell the user, so one dropped packet is silent. */
const FAILURES_BEFORE_OFFLINE = 2;

function set(value: boolean) {
  if (value === online) return;
  online = value;
  listeners.forEach((listener) => listener(online));
}

export function reportReachable() {
  failures = 0;
  set(true);
}

export function reportUnreachable() {
  failures += 1;
  if (failures >= FAILURES_BEFORE_OFFLINE) set(false);
}

export function isOnline() {
  return online;
}

export function subscribeConnectivity(listener: Listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Test hook. */
export function resetConnectivity() {
  online = true;
  failures = 0;
}
