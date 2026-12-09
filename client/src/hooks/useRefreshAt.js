import { useEffect, useRef } from 'react';

const MAX_TIMEOUT = 2 ** 31 - 1; // setTimeout overflows past ~24.8 days

/**
 * Calls `callback` just after the next of `times` passes, e.g. when a poll
 * opens or closes, so the page flips state without a manual refresh.
 */
export default function useRefreshAt(times, callback) {
  const cb = useRef(callback);
  cb.current = callback;
  const key = times.filter(Boolean).map((t) => new Date(t).getTime()).join('|');

  useEffect(() => {
    const now = Date.now();
    const next = key
      .split('|')
      .map(Number)
      .filter((t) => t > now)
      .sort((a, b) => a - b)[0];
    if (!next) return undefined;
    const delay = next - now + 1000; // a second of slack so the server agrees the time has passed
    if (delay > MAX_TIMEOUT) return undefined;
    const timer = setTimeout(() => cb.current(), delay);
    return () => clearTimeout(timer);
  }, [key]);
}
