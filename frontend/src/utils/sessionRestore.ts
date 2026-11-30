/** Bound secure storage and profile validation with one startup deadline. */
export async function restoreWithinDeadline<T>(
  restore: (signal: AbortSignal) => Promise<T>, signal: AbortSignal, timeoutMs = 5000,
): Promise<T | undefined> {
  if (signal.aborted) return;
  const request = new AbortController();
  let finish!: () => void;
  const deadline = new Promise<undefined>(resolve => {
    finish = () => {
      resolve(undefined);
      request.abort();
    };
  });
  const timer = setTimeout(finish, timeoutMs);
  signal.addEventListener('abort', finish, { once: true });
  try {
    return await Promise.race([deadline, restore(request.signal)]);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', finish);
  }
}
