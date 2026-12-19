import { useState, useCallback, useEffect } from 'react';
export default function useWorkspaceData(api, path, poll) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  const data = result?.path === path ? result.data : null;
  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function fetchData() {
      clearTimeout(timer);
      timer = undefined;
      setError('');
      try {
        const data = await api(path, { signal: controller.signal });
        if (!controller.signal.aborted) setResult({ data, path });
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message);
      } finally {
        if (poll && !controller.signal.aborted) {
          timer = setTimeout(refreshVisible, 30000);
        }
      }
    }
    function refreshVisible() {
      if (!document.hidden && timer !== undefined) void fetchData();
    }
    void fetchData();
    if (poll) document.addEventListener('visibilitychange', refreshVisible);
    return () => {
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refreshVisible);
    };
  }, [api, path, revision, poll]);
  return { data, error, reload };
}
