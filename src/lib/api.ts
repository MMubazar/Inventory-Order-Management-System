'use client';

/**
 * Single API client for the whole app.
 *
 * - Requests go through the Next rewrite at /api/proxy so the browser sees one
 *   origin (no CORS preflight, cookies just work).
 * - A 401 triggers exactly one refresh attempt; concurrent 401s share that
 *   attempt rather than each firing their own, then the original requests replay.
 * - Errors surface as `ApiError` carrying the server's code and per-field details,
 *   so forms can show validation messages inline.
 */

const BASE = process.env.NEXT_PUBLIC_API_BASE ?? '/api/proxy';
const ACCESS_KEY = 'ims.accessToken';
const REFRESH_KEY = 'ims.refreshToken';

export interface ApiErrorDetail {
  field?: string;
  message: string;
  code?: string;
  [key: string]: unknown;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: ApiErrorDetail[] | Record<string, unknown>;
  readonly requestId?: string;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: ApiErrorDetail[] | Record<string, unknown>,
    requestId?: string
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }

  /** Maps VALIDATION_ERROR details onto react-hook-form field names. */
  get fieldErrors(): Record<string, string> {
    if (!Array.isArray(this.details)) return {};
    return Object.fromEntries(
      this.details.filter((d) => d.field).map((d) => [d.field as string, d.message])
    );
  }

  get isAuth() {
    return this.status === 401;
  }
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
  [key: string]: unknown;
}

export interface Envelope<T> {
  data: T;
  meta?: PageMeta;
}

/** What /auth/login and /auth/signup both return. */
export interface SessionPayload {
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    warehouses: string[];
    avatarKey?: string;
  };
  permissions: string[];
  accessToken: string;
  refreshToken: string;
}

export const tokens = {
  get access() {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(ACCESS_KEY);
  },
  get refresh() {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(REFRESH_KEY);
  },
  set(access: string, refresh?: string) {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(ACCESS_KEY, access);
    if (refresh) window.localStorage.setItem(REFRESH_KEY, refresh);
  },
  clear() {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(ACCESS_KEY);
    window.localStorage.removeItem(REFRESH_KEY);
  },
};

let refreshInFlight: Promise<boolean> | null = null;

async function refreshSession(): Promise<boolean> {
  const refreshToken = tokens.refresh;
  if (!refreshToken) return false;

  refreshInFlight ??= (async () => {
    try {
      const res = await fetch(`${BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
        credentials: 'include',
      });
      if (!res.ok) return false;
      const body = (await res.json()) as { data: { accessToken: string; refreshToken: string } };
      tokens.set(body.data.accessToken, body.data.refreshToken);
      return true;
    } catch {
      return false;
    } finally {
      // Allow a later 401 to start a fresh attempt.
      setTimeout(() => {
        refreshInFlight = null;
      }, 0);
    }
  })();

  return refreshInFlight;
}

type Body = Record<string, unknown> | unknown[] | FormData | undefined;

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: Body;
  signal?: AbortSignal;
  /** Set false for the login/refresh calls themselves. */
  auth?: boolean;
  retryOn401?: boolean;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<Envelope<T>> {
  const { method = 'GET', body, signal, auth = true, retryOn401 = true } = options;

  const headers: Record<string, string> = {};
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (!isFormData && body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && tokens.access) headers.Authorization = `Bearer ${tokens.access}`;

  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : isFormData ? (body as FormData) : JSON.stringify(body),
      signal,
      credentials: 'include',
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new ApiError(0, 'NETWORK', 'Cannot reach the API. Check that the server is running.');
  }

  if (response.status === 401 && auth && retryOn401) {
    if (await refreshSession()) {
      return request<T>(path, { ...options, retryOn401: false });
    }
    tokens.clear();
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
    }
  }

  if (response.status === 204) return { data: undefined as T };

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    if (!response.ok) {
      throw new ApiError(response.status, 'INTERNAL', `Request failed with status ${response.status}`);
    }
    return { data: (await response.text()) as unknown as T };
  }

  const payload = (await response.json()) as {
    success?: boolean;
    data?: T;
    meta?: PageMeta;
    error?: { code: string; message: string; details?: ApiErrorDetail[]; requestId?: string };
  };

  if (!response.ok || payload.success === false) {
    throw new ApiError(
      response.status,
      payload.error?.code ?? 'INTERNAL',
      payload.error?.message ?? 'Something went wrong',
      payload.error?.details,
      payload.error?.requestId
    );
  }

  return { data: payload.data as T, meta: payload.meta };
}

export const api = {
  get: <T>(path: string, signal?: AbortSignal) => request<T>(path, { signal }),
  post: <T>(path: string, body?: Body) => request<T>(path, { method: 'POST', body }),
  patch: <T>(path: string, body?: Body) => request<T>(path, { method: 'PATCH', body }),
  put: <T>(path: string, body?: Body) => request<T>(path, { method: 'PUT', body }),
  del: <T>(path: string) => request<T>(path, { method: 'DELETE' }),

  /** Unwraps the envelope for callers that do not need pagination metadata. */
  data: async <T>(path: string, signal?: AbortSignal) => (await request<T>(path, { signal })).data,

  login: (email: string, password: string) =>
    request<SessionPayload>('/auth/login', {
      method: 'POST',
      body: { email, password },
      auth: false,
      retryOn401: false,
    }),

  /** Creates an account and opens a session in one call. Role comes from the server. */
  signup: (name: string, email: string, password: string) =>
    request<SessionPayload>('/auth/signup', {
      method: 'POST',
      body: { name, email, password },
      auth: false,
      retryOn401: false,
    }),

  /** Streams a file download (report CSV, label PNG) with auth attached. */
  download: async (path: string, filename: string) => {
    const res = await fetch(`${BASE}${path}`, {
      headers: tokens.access ? { Authorization: `Bearer ${tokens.access}` } : {},
      credentials: 'include',
    });
    if (!res.ok) throw new ApiError(res.status, 'INTERNAL', 'Download failed');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  },

  /** Authenticated object URL for <img src>, used for barcode/QR previews. */
  blobUrl: async (path: string) => {
    const res = await fetch(`${BASE}${path}`, {
      headers: tokens.access ? { Authorization: `Bearer ${tokens.access}` } : {},
      credentials: 'include',
    });
    if (!res.ok) throw new ApiError(res.status, 'INTERNAL', 'Could not load image');
    return URL.createObjectURL(await res.blob());
  },
};
