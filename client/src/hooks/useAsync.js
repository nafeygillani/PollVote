import { useCallback, useEffect, useState } from 'react';

/**
 * Runs an async loader whenever deps change.
 * Returns { data, isDemo, loading, error, reload, setData }.
 */
export default function useAsync(loader, deps = []) {
  const [state, setState] = useState({ data: null, isDemo: false, loading: true, error: null });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    loader()
      .then((res) => active && setState({ data: res.data, isDemo: res.isDemo, loading: false, error: null }))
      .catch((error) => active && setState({ data: null, isDemo: false, loading: false, error }));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const setData = useCallback((data) => setState((s) => ({ ...s, data })), []);

  return { ...state, reload, setData };
}
