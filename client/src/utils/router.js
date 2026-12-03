export function normalizePath(rawPath) {
  const path = String(rawPath || '/').split('?')[0].split('#')[0];
  if (path.length > 1 && path.endsWith('/')) {
    return path.slice(0, -1);
  }
  return path || '/';
}

/**
 * Match a browser pathname to an application route.
 */
export function matchRoute(rawPathname) {
  const path = normalizePath(rawPathname);

  if (path === '/') return { name: 'landing', path, params: {} };
  if (path === '/login') return { name: 'login', path, params: {} };
  if (path === '/register') return { name: 'register', path, params: {} };
  if (path === '/dashboard') return { name: 'dashboard', path, params: {} };
  if (path === '/editor') return { name: 'editor', path, params: {} };
  if (path === '/admin') return { name: 'admin', path, params: {} };

  const publicMatch = path.match(/^\/u\/([^/]+)$/);
  if (publicMatch) {
    let slug = publicMatch[1];
    try {
      slug = decodeURIComponent(slug);
    } catch {
      // Keep raw segment if malformed percent-encoding
    }
    return { name: 'public', path, params: { slug } };
  }

  return { name: 'not-found', path, params: {} };
}

export const NAV_EVENT = 'devfolio:navigate';

export function navigateTo(to, { replace = false } = {}) {
  if (typeof window === 'undefined') return;
  const target = to.startsWith('/') ? to : `/${to}`;
  if (normalizePath(window.location.pathname) === normalizePath(target) && !replace) {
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
