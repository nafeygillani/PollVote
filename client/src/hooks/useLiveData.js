import { useEffect, useRef, useState } from 'react';

/**
 * Re-fetches in the background every `interval` ms while `enabled`, pausing
 * while the tab is hidden and catching up as soon as it is visible again.
 * Returns { updatedAt, failed } for a "last updated" indicator.
 */
export default function useLiveData(fetcher, onData, { enabled, interval = 5000 }) {
  const [updatedAt, setUpdatedAt] = useState(() => new Date());
  const [failed, setFailed] = useState(false);
  const latest = useRef({ fetcher, onData });
  latest.current = { fetcher, onData };

  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    let inFlight = false;

    const tick = async () => {
      if (document.hidden || inFlight) return;
      inFlight = true;
      try {
        const result = await latest.current.fetcher();
        if (!active) return;
        latest.current.onData(result);
        setUpdatedAt(new Date());
        setFailed(false);
      } catch {
        if (active) setFailed(true);
      } finally {
        inFlight = false;
      }
    };

    const timer = setInterval(tick, interval);
    const onVisible = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', tick);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', tick);
    };
  }, [enabled, interval]);

  return { updatedAt, failed };
}
