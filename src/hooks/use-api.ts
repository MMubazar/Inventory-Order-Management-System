'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, type PageMeta } from '@/lib/api';

interface QueryState<T> {
  data: T | undefined;
  meta: PageMeta | undefined;
  loading: boolean;
  error: unknown;
  refetch: () => void;
}

/**
 * Minimal fetch hook: aborts the previous request when the path changes, so a
 * fast-typing filter never lands stale results, and exposes `refetch` for
 * post-mutation refreshes.
 */
export function useApi<T>(path: string | null, deps: unknown[] = []): QueryState<T> {
  const [data, setData] = useState<T>();
  const [meta, setMeta] = useState<PageMeta>();
  const [loading, setLoading] = useState(Boolean(path));
  const [error, setError] = useState<unknown>(null);
  const [nonce, setNonce] = useState(0);
  const controller = useRef<AbortController>();

  useEffect(() => {
    if (!path) {
      setLoading(false);
      return;
    }

    controller.current?.abort();
    const ac = new AbortController();
    controller.current = ac;

    setLoading(true);
    setError(null);

    api
      .get<T>(path, ac.signal)
      .then((res) => {
        if (ac.signal.aborted) return;
        setData(res.data);
        setMeta(res.meta);
      })
      .catch((err: unknown) => {
        if (ac.signal.aborted || (err as Error)?.name === 'AbortError') return;
        setError(err);
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });

    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, nonce, ...deps]);

  const refetch = useCallback(() => setNonce((n) => n + 1), []);

  return useMemo(() => ({ data, meta, loading, error, refetch }), [data, meta, loading, error, refetch]);
}

/** Tracks in-flight state for a single mutation so buttons can show progress. */
export function useMutation<Args extends unknown[], Result>(fn: (...args: Args) => Promise<Result>) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const run = useCallback(
    async (...args: Args): Promise<Result | undefined> => {
      setLoading(true);
      setError(null);
      try {
        return await fn(...args);
      } catch (err) {
        setError(err);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [fn]
  );

  return { run, loading, error };
}

/** Debounced value, used by search inputs. */
export function useDebounced<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

/** Polls an endpoint on an interval; pauses while the tab is hidden. */
export function usePolling<T>(path: string, intervalMs: number): QueryState<T> {
  const query = useApi<T>(path);
  const { refetch } = query;

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible') refetch();
    };
    const timer = setInterval(tick, intervalMs);
    return () => clearInterval(timer);
  }, [refetch, intervalMs]);

  return query;
}
