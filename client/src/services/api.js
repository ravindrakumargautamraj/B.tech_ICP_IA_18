const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';
export async function generatePreview(username) {
  const response = await fetch(`${API_BASE}/github/preview/${encodeURIComponent(username)}`);
  const body = await response.json();
  if (!response.ok) throw new Error(body.message || body.error || 'Request failed');
  return body.data;
}
