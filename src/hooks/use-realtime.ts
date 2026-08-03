'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { tokens } from '@/lib/api';

export type RealtimeEvent =
  | 'stock.changed'
  | 'stock.low'
  | 'order.created'
  | 'order.status'
  | 'order.payment'
  | 'purchase_order.status'
  | 'purchase_order.received'
  | 'return.status'
  | 'pick_list.updated'
  | 'notification.created'
  | 'connected'
  | 'pong';

export interface RealtimeMessage {
  event: RealtimeEvent;
  warehouse?: string;
  payload: Record<string, unknown>;
  at: string;
}

export type ConnectionState = 'connecting' | 'open' | 'closed' | 'unsupported';

type Handler = (message: RealtimeMessage) => void;

/**
 * One WebSocket per browser tab, shared by every component.
 *
 * A socket per hook instance would open a dozen connections on a page with a
 * dozen live widgets, so the connection is module-level and components register
 * handlers against it. Reconnect uses exponential backoff with jitter — a server
 * restart otherwise means every open tab retrying in lockstep.
 */
const handlers = new Map<symbol, { events: Set<RealtimeEvent> | null; handler: Handler }>();
const stateListeners = new Set<(state: ConnectionState) => void>();

let socket: WebSocket | null = null;
let state: ConnectionState = 'closed';
let attempt = 0;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let subscribedWarehouses: string[] = [];
let intentionallyClosed = false;

function setState(next: ConnectionState) {
  state = next;
  for (const listener of stateListeners) listener(next);
}

function socketUrl(): string | null {
  const token = tokens.access;
  if (!token) return null;

  // Derive from the current origin so the same build works on any host, and
  // upgrade to wss:// whenever the page itself is served over TLS.
  const base = process.env.NEXT_PUBLIC_API_BASE ?? '/api/proxy';
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';

  if (base.startsWith('http')) {
    const url = new URL(base);
    return `${url.protocol === 'https:' ? 'wss:' : 'ws:'}//${url.host}${url.pathname.replace(/\/$/, '')}/realtime?token=${encodeURIComponent(token)}`;
  }

  // Behind the Next proxy the API sits at /api/v1, which the rewrite maps from
  // /api/proxy. WebSockets cannot go through that rewrite, so target the API
  // origin directly when one is exposed, else assume same-origin.
  const apiOrigin = process.env.NEXT_PUBLIC_WS_ORIGIN ?? window.location.host;
  return `${protocol}//${apiOrigin}/api/v1/realtime?token=${encodeURIComponent(token)}`;
}

function connect() {
  if (typeof window === 'undefined') return;
  if (typeof WebSocket === 'undefined') {
    setState('unsupported');
    return;
  }
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) return;

  const url = socketUrl();
  if (!url) {
    setState('closed');
    return;
  }

  intentionallyClosed = false;
  setState('connecting');

  try {
    socket = new WebSocket(url);
  } catch {
    setState('closed');
    scheduleReconnect();
    return;
  }

  socket.onopen = () => {
    attempt = 0;
    setState('open');
    if (subscribedWarehouses.length) {
      socket?.send(JSON.stringify({ action: 'subscribe', warehouses: subscribedWarehouses }));
    }
  };

  socket.onmessage = (raw) => {
    let message: RealtimeMessage;
    try {
      message = JSON.parse(raw.data as string) as RealtimeMessage;
    } catch {
      return;
    }

    for (const { events, handler } of handlers.values()) {
      if (events && !events.has(message.event)) continue;
      try {
        handler(message);
      } catch {
        // A throwing subscriber must not stop the others receiving the event.
      }
    }
  };

  socket.onclose = () => {
    socket = null;
    setState('closed');
    if (!intentionallyClosed) scheduleReconnect();
  };

  socket.onerror = () => {
    // `onclose` always follows, so reconnection is handled there.
  };
}

function scheduleReconnect() {
  if (reconnectTimer) return;
  if (!tokens.access) return;

  attempt += 1;
  // 1s, 2s, 4s … capped at 30s, plus jitter so tabs do not retry in lockstep.
  const backoff = Math.min(30_000, 1000 * 2 ** Math.min(attempt, 5));
  const delay = backoff + Math.random() * 1000;

  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connect();
  }, delay);
}

function disconnect() {
  intentionallyClosed = true;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  socket?.close();
  socket = null;
  setState('closed');
}

/**
 * Subscribes to realtime events.
 *
 * `events` narrows what the handler receives; omit it for everything. The handler
 * is held in a ref so callers can pass an inline arrow without re-subscribing on
 * every render.
 */
export function useRealtime(
  handler: Handler,
  events?: RealtimeEvent[],
  options: { warehouses?: string[]; enabled?: boolean } = {}
): { state: ConnectionState } {
  const { enabled = true } = options;
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  const [connectionState, setConnectionState] = useState<ConnectionState>(state);

  useEffect(() => {
    const listener = (next: ConnectionState) => setConnectionState(next);
    stateListeners.add(listener);
    return () => {
      stateListeners.delete(listener);
    };
  }, []);

  const eventKey = events?.join(',') ?? '*';

  useEffect(() => {
    if (!enabled) return;

    const id = Symbol('realtime-subscriber');
    handlers.set(id, {
      events: events ? new Set(events) : null,
      handler: (message) => handlerRef.current(message),
    });

    connect();

    return () => {
      handlers.delete(id);
      // Last subscriber leaving closes the socket rather than leaving it idle.
      if (handlers.size === 0) disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventKey, enabled]);

  // Reconnect promptly when the tab comes back or the network returns, instead
  // of waiting out the backoff.
  useEffect(() => {
    if (!enabled) return;

    const wake = () => {
      if (document.visibilityState === 'visible' && state === 'closed') {
        attempt = 0;
        connect();
      }
    };

    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => {
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
    };
  }, [enabled]);

  return { state: connectionState };
}

/** Narrows delivery server-side to specific warehouses. */
export function subscribeWarehouses(warehouseIds: string[]): void {
  subscribedWarehouses = warehouseIds;
  if (socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ action: 'subscribe', warehouses: warehouseIds }));
  }
}

/**
 * Re-runs `onEvent` at most once per `windowMs`, so a burst of stock changes
 * triggers one refetch rather than fifty.
 */
export function useRealtimeRefresh(
  onEvent: () => void,
  events: RealtimeEvent[],
  windowMs = 1200
): { state: ConnectionState } {
  const pending = useRef(false);
  const callback = useRef(onEvent);
  callback.current = onEvent;

  const throttled = useCallback(() => {
    if (pending.current) return;
    pending.current = true;
    setTimeout(() => {
      pending.current = false;
      callback.current();
    }, windowMs);
  }, [windowMs]);

  return useRealtime(throttled, events);
}
