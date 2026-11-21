const BASE = process.env.EXPO_PUBLIC_BACKEND_URL ?? "http://127.0.0.1:8001";
const REQUEST_TIMEOUT_MS = 65000;

let token: string | null = null;
let onUnauthorized: (() => void) | null = null;

export const setToken = (t: string | null) => (token = t);
export const setUnauthorizedHandler = (fn: () => void) => (onUnauthorized = fn);

export class ApiError extends Error {
  constructor(public status: number, public detail: string) {
    super(detail);
  }
}

export async function api<T = any>(path: string, opts: { method?: string; body?: any } = {}): Promise<T> {
  let res: Response;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method: opts.method ?? (opts.body ? "POST" : "GET"),
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: controller.signal,
    });
  } catch (error) {
    throw new ApiError(0, error instanceof DOMException && error.name === "AbortError" ? "TIMEOUT" : "NETWORK");
  } finally {
    clearTimeout(timeout);
  }
  if (res.status === 401 && token) onUnauthorized?.();
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const d = data?.detail;
    throw new ApiError(res.status, typeof d === "string" ? d : Array.isArray(d) ? d[0]?.msg ?? "Error" : "Error");
  }
  return data as T;
}

export const todayBaku = () => new Date(Date.now() + 4 * 3600 * 1000).toISOString().slice(0, 10);
