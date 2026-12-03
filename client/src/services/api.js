const DEFAULT_API_BASE = 'http://localhost:5000/api/v1';

export function getApiBase() {
  return (import.meta?.env?.VITE_API_URL || DEFAULT_API_BASE).replace(/\/+$/, '');
}

/**
 * Structured error returned by the API client for consistent UI error and dependency handling.
 */
export class ApiError extends Error {
  constructor(message, { status = 0, payload = null, endpoint = '' } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
    this.endpoint = endpoint;
    this.isNetworkError = status === 0;
    this.isUnauthorized = status === 401;
    this.isForbidden = status === 403;
    this.isNotFound = status === 404;
    this.isEndpointUnavailable = status === 404 || status === 501;
  }
}

async function parseResponseBody(response) {
  const contentType = response.headers?.get?.('content-type') || '';
  if (contentType.includes('application/json')) {
    return response.json();
  }
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

/**
 * Execute an API request against the configured backend base URL.
 */
export async function apiRequest(path, { method = 'GET', body, token, headers = {}, fetchImpl = globalThis.fetch, signal } = {}) {
  if (typeof fetchImpl !== 'function') {
    throw new ApiError('Fetch API is unavailable in this environment.');
  }

  const url = `${getApiBase()}${path.startsWith('/') ? path : `/${path}`}`;
  const requestHeaders = { ...headers };
  if (body !== undefined && !requestHeaders['Content-Type']) {
    requestHeaders['Content-Type'] = 'application/json';
  }
  if (token) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetchImpl(url, {
      method,
      headers: requestHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new ApiError('Cannot reach the backend server. Ensure the API is running.', {
      status: 0,
      endpoint: path
    });
  }

  const parsed = await parseResponseBody(response);
  if (!response.ok) {
    const message = parsed?.message || parsed?.error || `Request failed (${response.status})`;
    throw new ApiError(message, {
      status: response.status,
      payload: parsed,
      endpoint: path
    });
  }

  return parsed;
}

/**
 * Member 2 health endpoint: GET /api/v1/health
 */
export async function checkApiHealth(options = {}) {
  return apiRequest('/health', options);
}

/**
 * Member 2 GitHub preview endpoint: GET /api/v1/github/preview/:username
 * Returns profile data plus backend cache/repository metadata.
 */
export async function fetchGithubPreview(username, options = {}) {
  const body = await apiRequest(`/github/preview/${encodeURIComponent(username)}`, options);
  return {
    profile: body.data,
    repositories: body.repositories ?? null,
    cache: body.cache || 'MISS'
  };
}

/**
 * Backward-compatible helper returning only the GitHub profile payload.
 */
export async function generatePreview(username, options = {}) {
  const { profile } = await fetchGithubPreview(username, options);
  return profile;
}

/**
 * Member 2 auth endpoints: POST /api/v1/auth/login & /api/v1/auth/register
 */
export async function loginUser({ email, password }, options = {}) {
  const body = await apiRequest('/auth/login', {
    ...options,
    method: 'POST',
    body: { email, password }
  });
  return body.data;
}

export async function registerUser({ name, email, password }, options = {}) {
  const body = await apiRequest('/auth/register', {
    ...options,
    method: 'POST',
    body: { name, email, password }
  });
  return body.data;
}

/**
 * Member 4 portfolio endpoints: GET & PATCH /api/v1/portfolios/me
 */
export async function getMyPortfolio(token, options = {}) {
  const body = await apiRequest('/portfolios/me', { ...options, token });
  return body.data;
}

export async function updateMyPortfolio(token, updates, options = {}) {
  const body = await apiRequest('/portfolios/me', {
    ...options,
    method: 'PATCH',
    token,
    body: updates
  });
  return body.data;
}

/**
 * Compatible endpoints for Member 3/4 future backend wiring (generation, public slug, resume PDF, admin).
 * Returns clear ApiError (404/501) when not yet mounted on server/src/app.js.
 */
export async function generatePortfolioFromGithub(token, githubUsername, options = {}) {
  const body = await apiRequest('/portfolios/me/generate', {
    ...options,
    method: 'POST',
    token,
    body: { githubUsername }
  });
  return body.data;
}

export async function getPublicPortfolio(slug, options = {}) {
  const body = await apiRequest(`/portfolios/public/${encodeURIComponent(slug)}`, options);
  return body.data;
}

export function getResumePdfEndpoint() {
  return `${getApiBase()}/portfolios/me/resume`;
}

export async function listAdminPortfolios(token, options = {}) {
  const body = await apiRequest('/admin/portfolios', { ...options, token });
  return body.data;
}

export async function updateAdminPortfolioStatus(token, portfolioId, status, options = {}) {
  const body = await apiRequest(`/admin/portfolios/${encodeURIComponent(portfolioId)}`, {
    ...options,
    method: 'PATCH',
    token,
    body: { status }
  });
  return body.data;
}
