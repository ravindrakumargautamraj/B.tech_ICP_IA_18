export function normalizePath(rawPath) {
  const path = String(rawPath || '/').split('?')[0].split('#')[0];
  if (path.length > 1 && path.endsWith('/')) {
    return path.slice(0, -1);
  }
  return path || '/';
}

export function parseQueryParams(rawSearch) {
  const source =
    rawSearch !== undefined
      ? String(rawSearch)
      : typeof window !== 'undefined'
        ? window.location.search
        : '';
  const params = new URLSearchParams(source.startsWith('?') ? source.slice(1) : source);
  const out = {};
  for (const [key, value] of params.entries()) {
    out[key] = value;
  }
  return out;
}

/**
 * Match a browser pathname to a PS01 application route.
 */
export function matchRoute(rawPathname) {
  const path = normalizePath(rawPathname);

  if (path === '/') return { name: 'landing', path, params: {} };
  if (path === '/login') return { name: 'login', path, params: {} };
  if (path === '/signup' || path === '/register') return { name: 'signup', path, params: {} };
  if (path === '/auth/callback') return { name: 'oauth-callback', path, params: {} };
  if (path === '/app' || path === '/dashboard') return { name: 'dashboard', path, params: {} };
  if (path === '/app/generate') return { name: 'generate', path, params: {} };
  if (path === '/app/editor' || path === '/editor') return { name: 'editor', path, params: {} };
  if (path === '/app/templates') return { name: 'templates', path, params: {} };
  if (path === '/app/analytics') return { name: 'analytics', path, params: {} };
  if (path === '/admin') return { name: 'admin', path, params: {} };

  const previewMatch = path.match(/^\/preview\/([^/]+)$/);
  if (previewMatch) {
    let username = previewMatch[1];
    try {
      username = decodeURIComponent(username);
    } catch {
      // Keep raw segment if malformed percent-encoding
    }
    return { name: 'preview', path, params: { username } };
  }

  const publicResumeMatch = path.match(/^\/u\/([^/]+)\/resume\.pdf$/i);
  if (publicResumeMatch) {
    let slug = publicResumeMatch[1];
    try {
      slug = decodeURIComponent(slug);
    } catch {
      // Keep raw segment
    }
    return { name: 'public-resume', path, params: { slug } };
  }

  const publicMatch = path.match(/^\/u\/([^/]+)$/);
  if (publicMatch) {
    let slug = publicMatch[1];
    try {
      slug = decodeURIComponent(slug);
    } catch {
      // Keep raw segment
    }
    return { name: 'public', path, params: { slug } };
  }

  return { name: 'not-found', path, params: {} };
}

export const NAV_EVENT = 'devfolio:navigate';

export function navigateTo(to, { replace = false } = {}) {
  if (typeof window === 'undefined') return;
  const target = to.startsWith('/') ? to : `/${to}`;
  const current = `${window.location.pathname}${window.location.search}`;
  if (current === target && !replace) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  if (replace) {
    window.history.replaceState({}, '', target);
  } else {
    window.history.pushState({}, '', target);
  }
  window.dispatchEvent(new CustomEvent(NAV_EVENT, { detail: { path: target } }));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
