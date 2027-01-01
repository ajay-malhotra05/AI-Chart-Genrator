let csrfToken: string | null = null;

interface ApiResponse {
  csrfToken?: string;
  error?: string;
}

async function responseJson<T>(response: Response): Promise<T> {
  let payload: T & ApiResponse;
  try {
    payload = await response.json() as T & ApiResponse;
  } catch {
    throw new Error('The local API returned an unreadable response.');
  }
  if (!response.ok) {
    if (response.status === 401 && typeof window !== 'undefined') {
      window.dispatchEvent(new Event('clarity:unauthorized'));
    }
    throw new Error(payload.error ?? `Request failed (${response.status}).`);
  }
  if (typeof payload.csrfToken === 'string') csrfToken = payload.csrfToken;
  return payload;
}

export async function initializeApiSession() {
  const tokenResponse = await fetch('/api/auth/csrf', { credentials: 'same-origin' });
  const tokenPayload = await responseJson<{ csrfToken: string; error?: string }>(tokenResponse);
  csrfToken = tokenPayload.csrfToken;
  return apiRequest<{ user: import('../auth/AuthProvider').AuthUser | null }>('/api/auth/me');
}

export async function apiRequest<T>(
  url: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers = new Headers({ Accept: 'application/json' });
  let body: BodyInit | undefined;
  if (options.body instanceof FormData) {
    body = options.body;
  } else if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(options.body);
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())) {
    if (!csrfToken) {
      await initializeApiSession();
    }
    if (!csrfToken) throw new Error('Could not establish a secure request token. Refresh the page and try again.');
    headers.set('X-CSRF-Token', csrfToken);
  }
  const response = await fetch(url, { method, headers, body, credentials: 'same-origin' });
  return responseJson<T>(response);
}

export async function apiDownload(url: string): Promise<Blob> {
  const response = await fetch(url, { credentials: 'same-origin' });
  if (!response.ok) {
    let message = `Request failed (${response.status}).`;
    if (response.status === 401 && typeof window !== 'undefined') {
      window.dispatchEvent(new Event('clarity:unauthorized'));
    }
    try {
      const payload = await response.json() as ApiResponse;
      if (payload.error) message = payload.error;
    } catch {
      if (response.status === 401) message = 'Please log in to continue.';
    }
    throw new Error(message);
  }
  return response.blob();
}

export function clearCsrfToken() {
  csrfToken = null;
}
