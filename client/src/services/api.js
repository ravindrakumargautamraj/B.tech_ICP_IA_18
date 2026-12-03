const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';
const TOKEN_KEY = 'ghp_access_token';

export function getAuthToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setAuthToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function clearAuthToken() {
  localStorage.removeItem(TOKEN_KEY);
}

async function apiRequest(path, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.success === false) {
    const message = body?.error?.message || body?.message || `Request failed (${response.status})`;
    const err = new Error(message);
    err.status = response.status;
    err.code = body?.error?.code || 'REQUEST_FAILED';
    err.details = body?.error?.details;
    throw err;
  }

  return body.data;
}

export async function generatePreview(username) {
  return apiRequest(`/github/preview/${encodeURIComponent(username)}`);
}

export async function registerUser(payload) {
  const data = await apiRequest('/auth/register', { method: 'POST', body: JSON.stringify(payload) });
  if (data?.token) setAuthToken(data.token);
  return data;
}

export async function loginUser(payload) {
  const data = await apiRequest('/auth/login', { method: 'POST', body: JSON.stringify(payload) });
  if (data?.token) setAuthToken(data.token);
  return data;
}

export async function logoutUser() {
  try {
    await apiRequest('/auth/logout', { method: 'POST' });
  } finally {
    clearAuthToken();
  }
}

export async function getMe() {
  return apiRequest('/auth/me');
}

export function getGitHubOAuthUrl() {
  return `${API_BASE}/auth/github`;
}

export async function createPortfolio(payload = {}) {
  return apiRequest('/portfolios', { method: 'POST', body: JSON.stringify(payload) });
}

export async function getMyPortfolio() {
  return apiRequest('/portfolios/me');
}

export async function deleteMyPortfolio() {
  return apiRequest('/portfolios/me', { method: 'DELETE' });
}

export async function updateMyPortfolio(payload) {
  return apiRequest('/portfolios/me', { method: 'PATCH', body: JSON.stringify(payload) });
}

export async function publishPortfolio(slug) {
  return apiRequest('/portfolios/me/publish', {
    method: 'POST',
    body: JSON.stringify(slug ? { slug } : {})
  });
}

export async function unpublishPortfolio() {
  return apiRequest('/portfolios/me/unpublish', { method: 'POST' });
}

export async function getMyAnalytics(days = 30) {
  return apiRequest(`/portfolios/me/analytics?days=${encodeURIComponent(days)}`);
}

export async function getTemplates() {
  return apiRequest('/templates');
}

export async function getAdminStats() {
  return apiRequest('/admin/stats');
}

export async function getAdminQuota() {
  return apiRequest('/admin/quota');
}

export async function getAdminGenerations(params = '') {
  return apiRequest(`/admin/generations${params}`);
}

export async function getAdminPortfolios(params = '') {
  return apiRequest(`/admin/portfolios${params}`);
}

export async function getAdminUsers(params = '') {
  return apiRequest(`/admin/users${params}`);
}

export async function updateAdminUser(id, payload) {
  return apiRequest(`/admin/users/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export async function takedownAdminPortfolio(id, payload) {
  return apiRequest(`/admin/portfolios/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export function getResumePdfUrl(slug) {
  return `${API_BASE}/public/portfolios/${encodeURIComponent(slug)}/resume.pdf`;
}
