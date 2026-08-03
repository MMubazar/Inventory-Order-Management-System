'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

export interface OfflineQueueState {
  online: boolean;
  /** Actions saved on this device, waiting for a connection. */
  pending: number;
  serviceWorkerReady: boolean;
  flush: () => void;
}

/**
 * Registers the service worker and tracks the offline write queue.
 *
 * The queue lives in the service worker (IndexedDB) rather than in React state so
 * it survives the tab being closed — a count taken in a basement is still there
 * tomorrow morning.
 */
export function useOfflineQueue(): OfflineQueueState {
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setOnline(navigator.onLine);

    const goOnline = () => {
      setOnline(true);
      // Ask the worker to drain as soon as we are back.
      navigator.serviceWorker?.controller?.postMessage({ type: 'flush-queue' });
    };
    const goOffline = () => setOnline(false);

    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    let cancelled = false;

    void navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((registration) => {
        if (cancelled) return;
        setReady(true);

        // Background Sync where available: the browser retries for us even if the
        // tab is closed. Not supported everywhere, hence the online listener too.
        const withSync = registration as ServiceWorkerRegistration & {
          sync?: { register: (tag: string) => Promise<void> };
        };
        void withSync.sync?.register('stockline-sync').catch(() => undefined);

        navigator.serviceWorker.controller?.postMessage({ type: 'queue-size' });
      })
      .catch(() => {
        // No service worker means no offline support; the app still works online.
        if (!cancelled) setReady(false);
      });

    const onMessage = (event: MessageEvent) => {
      const data = event.data as {
        type?: string;
        size?: number;
        synced?: number;
        failed?: number;
        remaining?: number;
        url?: string;
        status?: number;
      };

      if (data.type === 'queue-size') setPending(data.size ?? 0);

      if (data.type === 'queued') {
        setPending((count) => count + 1);
        toast.info('Saved on this device', {
          description: 'It will sync automatically when you are back online.',
        });
      }

      if (data.type === 'sync-complete') {
        setPending(data.remaining ?? 0);
        if (data.synced) {
          toast.success(`${data.synced} queued action${data.synced === 1 ? '' : 's'} synced`);
        }
      }

      if (data.type === 'sync-rejected') {
        toast.error('A queued action was rejected by the server', {
          description: `${data.url ?? 'Action'} returned ${data.status ?? 'an error'}. Redo it manually.`,
        });
      }
    };

    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener('message', onMessage);
    };
  }, []);

  const flush = useCallback(() => {
    navigator.serviceWorker?.controller?.postMessage({ type: 'flush-queue' });
  }, []);

  return { online, pending, serviceWorkerReady: ready, flush };
}

/** Tracks whether the app can be installed to the home screen. */
export function useInstallPrompt(): { canInstall: boolean; promptInstall: () => void; installed: boolean } {
  const [event, setEvent] = useState<(Event & { prompt: () => Promise<void> }) | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    setInstalled(window.matchMedia('(display-mode: standalone)').matches);

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as Event & { prompt: () => Promise<void> });
    };
    const onInstalled = () => {
      setInstalled(true);
      setEvent(null);
    };

    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  return {
    canInstall: event !== null && !installed,
    installed,
    promptInstall: () => {
      void event?.prompt();
      setEvent(null);
    },
  };
}
