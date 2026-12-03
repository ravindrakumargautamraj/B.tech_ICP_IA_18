const GITHUB_USERNAME_REGEX = /^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SLUG_REGEX = /^[a-z0-9-]{3,30}$/;

export function stripHtmlText(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function validateGithubUsername(rawValue) {
  const value = String(rawValue || '').trim();
  if (!value) {
    return { valid: false, value, error: 'Please enter a GitHub username.' };
  }
  if (!GITHUB_USERNAME_REGEX.test(value)) {
    return {
      valid: false,
      value,
      error: 'GitHub usernames must be 1–39 characters using letters, numbers, or single hyphens.'
    };
  }
  return { valid: true, value, error: '' };
}

export function validateSlug(rawValue) {
  const value = String(rawValue || '').trim().toLowerCase();
  if (!value) return 'Public slug is required.';
  if (!SLUG_REGEX.test(value)) {
    return 'Slug must be 3–30 lowercase letters, numbers, or hyphens.';
  }
  return '';
}

export function validateEmail(rawValue) {
  const value = String(rawValue || '').trim().toLowerCase();
  if (!value) return 'Email address is required.';
  if (!EMAIL_REGEX.test(value)) return 'Please enter a valid email address.';
  return '';
}

export function validateLoginForm({ email, password }) {
  const errors = {};
  const emailError = validateEmail(email);
  if (emailError) errors.email = emailError;
  if (!password || String(password).length === 0) {
    errors.password = 'Password is required.';
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors
  };
}

export function validateRegisterForm({ name, email, password, githubUsername }) {
  const errors = {};
  if (String(name || '').trim().length < 2) {
    errors.name = 'Full name must be at least 2 characters.';
  }
  const emailError = validateEmail(email);
  if (emailError) errors.email = emailError;
  if (!password || String(password).length < 8) {
    errors.password = 'Password must be at least 8 characters.';
  }
  if (githubUsername && String(githubUsername).trim()) {
    const ghCheck = validateGithubUsername(githubUsername);
    if (!ghCheck.valid) errors.githubUsername = ghCheck.error;
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors
  };
}

/**
 * Permit only safe http(s) or mailto URLs (prevents javascript:/data: XSS).
 */
export function sanitizeHttpUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const withProtocol =
      /^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProtocol);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}
