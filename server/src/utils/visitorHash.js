import crypto from 'node:crypto';

/**
 * Derive a daily privacy-preserving visitor hash from IP + User-Agent + UTC date.
 * Raw IP addresses are never stored.
 */
export function buildVisitorHash(req, date = new Date()) {
  const forwarded = req.headers?.['x-forwarded-for'];
  const rawIp = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : req.ip || req.socket?.remoteAddress || 'unknown';
  const userAgent = String(req.headers?.['user-agent'] || 'unknown');
  const day = date.toISOString().slice(0, 10);

  return crypto
    .createHash('sha256')
    .update(`${rawIp}|${userAgent}|${day}`)
    .digest('hex');
}
