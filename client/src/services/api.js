const DEFAULT_API_BASE = 'http://localhost:5000/api/v1';
const TOKEN_KEY = 'ghp_access_token';
const PENDING_CLAIM_KEY = 'devfolio_pending_claim_username';

export function getApiBase() {
  const configured =
    typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_URL
      ? import.meta.env.VITE_API_URL
      : DEFAULT_API_BASE;
  return String(configured).replace(/\/+$/, '');
}

export function getAuthToken() {
  if (typeof globalThis.localStorage === 'undefined') return '';
  return globalThis.localStorage.getItem(TOKEN_KEY) || '';
}

export function setAuthToken(token) {
  if (typeof globalThis.localStorage === 'undefined') return;
  if (token) globalThis.localStorage.setItem(TOKEN_KEY, token);
  else globalThis.localStorage.removeItem(TOKEN_KEY);
}

export function clearAuthToken() {
  if (typeof globalThis.localStorage === 'undefined') return;
  globalThis.localStorage.removeItem(TOKEN_KEY);
}

export function setPendingClaimUsername(username) {
  if (typeof globalThis.sessionStorage === 'undefined') return;
  if (username) globalThis.sessionStorage.setItem(PENDING_CLAIM_KEY, String(username).trim());
  else globalThis.sessionStorage.removeItem(PENDING_CLAIM_KEY);
}

export function getPendingClaimUsername() {
  if (typeof globalThis.sessionStorage === 'undefined') return '';
  return globalThis.sessionStorage.getItem(PENDING_CLAIM_KEY) || '';
}

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'REQUEST_FAILED', details, payload = null, retryAfter = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.payload = payload;
    this.retryAfter = retryAfter;
  }
}

async function apiRequest(path, options = {}) {
  const { fetchImpl = globalThis.fetch, skipAuth = false, timeoutMs = 0, ...fetchOptions } = options;
  if (typeof fetchImpl !== 'function') {
    throw new ApiError('Fetch API is unavailable in this environment.');
  }

  const token = skipAuth ? '' : getAuthToken();
  const headers = {
    ...(fetchOptions.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(fetchOptions.headers || {})
  };

  let controller = null;
  let timer = null;
  let timedOut = false;
  let signal = fetchOptions.signal;
  if (!signal && timeoutMs > 0 && typeof AbortController !== 'undefined') {
    controller = new AbortController();
    signal = controller.signal;
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
  }

  let response;
  try {
    response = await fetchImpl(`${getApiBase()}${path}`, {
      ...fetchOptions,
      ...(signal ? { signal } : {}),
      headers
    });
  } catch (err) {
    if (timedOut) {
      throw new ApiError('The server took too long to respond. Please try again.', {
        status: 0,
        code: 'REQUEST_TIMEOUT'
      });
    }
    if (err?.name === 'AbortError') throw err;
    throw new ApiError('Cannot reach the backend server. Ensure the API is running.', { status: 0, code: 'NETWORK_ERROR' });
  } finally {
    if (timer) clearTimeout(timer);
  }

  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.success === false) {
    const message = body?.error?.message || body?.message || `Request failed (${response.status})`;
    throw new ApiError(message, {
      status: response.status,
      code: body?.error?.code || 'REQUEST_FAILED',
      details: body?.error?.details,
      payload: body,
      retryAfter: response.headers?.get?.('retry-after') || null
    });
  }

  return body;
}

export async function checkApiHealth(options = {}) {
  const body = await apiRequest('/health', options);
  return body.data || body;
}

export async function generatePreview(username, options = {}) {
  const body = await apiRequest(`/github/preview/${encodeURIComponent(username)}`, options);
  return body.data;
}

/**
 * Unsaved full portfolio preview via POST /api/v1/preview (rate-limited by IP 3/hr).
 */
export async function createVisitorPreview(username, options = {}) {
  const body = await apiRequest('/preview', {
    ...options,
    method: 'POST',
    skipAuth: true,
    body: JSON.stringify({ username })
  });
  return body.data;
}

export async function registerUser(payload, options = {}) {
  const body = await apiRequest('/auth/register', {
    ...options,
    method: 'POST',
    body: JSON.stringify(payload)
  });
  if (body.data?.token) setAuthToken(body.data.token);
  return body.data;
}

export async function loginUser(payload, options = {}) {
  const body = await apiRequest('/auth/login', {
    ...options,
    method: 'POST',
    body: JSON.stringify(payload)
  });
  if (body.data?.token) setAuthToken(body.data.token);
  return body.data;
}

export async function logoutUser(options = {}) {
  try {
    await apiRequest('/auth/logout', { ...options, method: 'POST' });
  } catch {
    // Clear local session even if backend is unreachable
  } finally {
    clearAuthToken();
  }
}

export async function getMe(options = {}) {
  const body = await apiRequest('/auth/me', { timeoutMs: 15000, ...options });
  return body.data;
}

export function getGitHubOAuthUrl() {
  return `${getApiBase()}/auth/github`;
}

export async function getGitHubOAuthStatus(options = {}) {
  const body = await apiRequest('/auth/github/status', { timeoutMs: 10000, ...options, skipAuth: true });
  return body.data;
}

export async function startGeneration(username, options = {}) {
  const body = await apiRequest('/generations', {
    ...options,
    method: 'POST',
    body: JSON.stringify({ username })
  });
  return body.data;
}

export function getGenerationStreamUrl(jobId) {
  const token = getAuthToken();
  const base = `${getApiBase()}/generations/${encodeURIComponent(jobId)}/stream`;
  return token ? `${base}?token=${encodeURIComponent(token)}` : base;
}

export async function createPortfolio(payload = {}, options = {}) {
  const body = await apiRequest('/portfolios', {
    ...options,
    method: 'POST',
    body: JSON.stringify(payload)
  });
  return body.data;
}

export async function getMyPortfolio(options = {}) {
  const body = await apiRequest('/portfolios/me', options);
  return body.data;
}

export async function deleteMyPortfolio(options = {}) {
  const body = await apiRequest('/portfolios/me', { ...options, method: 'DELETE' });
  return body.data;
}

export async function updateMyPortfolio(payload, options = {}) {
  const body = await apiRequest('/portfolios/me', {
    ...options,
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
  return body.data;
}

export async function syncMyPortfolio(options = {}) {
  const body = await apiRequest('/portfolios/me/sync', {
    ...options,
    method: 'POST'
  });
  return { portfolio: body.data, meta: body.meta || null, message: body.message };
}

export async function publishPortfolio(slug, options = {}) {
  const body = await apiRequest('/portfolios/me/publish', {
    ...options,
    method: 'POST',
    body: JSON.stringify(slug ? { slug } : {})
  });
  return body.data;
}

export async function unpublishPortfolio(options = {}) {
  const body = await apiRequest('/portfolios/me/unpublish', {
    ...options,
    method: 'POST'
  });
  return body.data;
}

export async function getMyAnalytics(days = 30, options = {}) {
  const body = await apiRequest(`/portfolios/me/analytics?days=${encodeURIComponent(days)}`, options);
  return body.data;
}

export async function getPublicPortfolio(slug, options = {}) {
  const body = await apiRequest(`/public/portfolios/${encodeURIComponent(slug)}`, {
    ...options,
    skipAuth: true
  });
  return body.data;
}

export async function trackPublicEvent(slug, payload, options = {}) {
  const body = await apiRequest(`/public/portfolios/${encodeURIComponent(slug)}/events`, {
    ...options,
    method: 'POST',
    skipAuth: true,
    keepalive: true,
    body: JSON.stringify(payload)
  });
  return body.data;
}

export async function getPublicSitemap(options = {}) {
  const body = await apiRequest('/public/sitemap', { ...options, skipAuth: true });
  return body.data;
}

export async function getTemplates(options = {}) {
  const body = await apiRequest('/templates', { ...options, skipAuth: true });
  return body.data;
}

export async function getAdminStats(options = {}) {
  const body = await apiRequest('/admin/stats', options);
  return body.data;
}

export async function getAdminQuota(limit = 50, options = {}) {
  const body = await apiRequest(`/admin/quota?limit=${encodeURIComponent(limit)}`, options);
  return body.data;
}

export async function getAdminGenerations(params = '', options = {}) {
  const body = await apiRequest(`/admin/generations${params}`, options);
  return body.data;
}

export async function getAdminUsers(params = '', options = {}) {
  const body = await apiRequest(`/admin/users${params}`, options);
  return body.data;
}

export async function updateAdminUser(id, payload, options = {}) {
  const body = await apiRequest(`/admin/users/${encodeURIComponent(id)}`, {
    ...options,
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
  return body.data;
}

export async function getAdminPortfolios(params = '', options = {}) {
  const body = await apiRequest(`/admin/portfolios${params}`, options);
  return body.data;
}

export async function takedownAdminPortfolio(id, payload, options = {}) {
  const body = await apiRequest(`/admin/portfolios/${encodeURIComponent(id)}`, {
    ...options,
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
  return body.data;
}

export async function getAdminTemplates(options = {}) {
  const body = await apiRequest('/admin/templates', options);
  return body.data;
}

export async function updateAdminTemplate(id, payload, options = {}) {
  const body = await apiRequest(`/admin/templates/${encodeURIComponent(id)}`, {
    ...options,
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
  return body.data;
}

export function getResumePdfUrl(slug) {
  return `${getApiBase()}/public/portfolios/${encodeURIComponent(slug)}/resume.pdf`;
}
