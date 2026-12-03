const GITHUB_USERNAME_REGEX = /^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

export function validateRegisterForm({ name, email, password }) {
  const errors = {};
  if (!String(name || '').trim()) {
    errors.name = 'Full name is required.';
  }
  const emailError = validateEmail(email);
  if (emailError) errors.email = emailError;
  if (!password || String(password).length < 8) {
    errors.password = 'Password must be at least 8 characters.';
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors
  };
}

/**
 * Permit only safe http(s) or mailto URLs (prevents javascript:/data: injection).
 */
export function sanitizeHttpUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const parsed = new URL(withProtocol);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}
