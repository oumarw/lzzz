import { useCallback, useEffect, useRef, useState } from 'react';
import { AiNotConfiguredError, AiRequestError } from '../services/ai';
import { useI18n } from '../i18n';

/** Runs one AI request at a time with loading, error and cancel-on-unmount handling. */
export function useAiTask<T>() {
  const { t } = useI18n();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => () => ctrl.current?.abort(), []);

  const run = useCallback(async (fn: (signal: AbortSignal) => Promise<T>): Promise<T | null> => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setLoading(true);
    setError('');
    try {
      return await fn(c.signal);
    } catch (e) {
      if ((e as Error).name === 'AbortError') return null;
      if (e instanceof AiNotConfiguredError) setError(t.status.aiOffText);
      else if (e instanceof AiRequestError && e.message === 'network') setError(t.common.network);
      else if (e instanceof AiRequestError && e.status === 429) setError(t.common.limit);
      else if (e instanceof AiRequestError && e.status === 401) setError(t.common.authRequired);
      else setError(t.common.error);
      return null;
    } finally {
      if (ctrl.current === c) setLoading(false);
    }
  }, [t]);

  return { run, loading, error, setError };
}
