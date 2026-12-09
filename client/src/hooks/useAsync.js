import { useCallback, useEffect, useState } from 'react';

/**
 * Runs an async loader whenever deps change.
 * Returns { data, meta, isDemo, loading, error, reload, setData }.
 * The previous data stays in place while a reload is in flight, so lists don't flash.
 */
export default function useAsync(loader, deps = []) {
  const [state, setState] = useState({ data: null, meta: undefined, isDemo: false, loading: true, error: null });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    loader()
      .then((res) => active && setState({ data: res.data, meta: res.meta, isDemo: res.isDemo, loading: false, error: null }))
      .catch((error) => active && setState({ data: null, meta: undefined, isDemo: false, loading: false, error }));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const setData = useCallback((data) => setState((s) => ({ ...s, data })), []);

  return { ...state, reload, setData };
}
