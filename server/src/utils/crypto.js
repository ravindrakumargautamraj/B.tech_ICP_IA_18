import crypto from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;

function getEncryptionKey(rawKey = process.env.TOKEN_ENC_KEY) {
  if (!rawKey || !/^[0-9a-fA-F]{64}$/.test(rawKey.trim())) {
    throw new Error('TOKEN_ENC_KEY must be a 64-character hex string (32 bytes)');
  }
  return Buffer.from(rawKey.trim(), 'hex');
}

/**
 * Encrypt a sensitive token at rest using AES-256-GCM.
 */
export function encryptToken(plainText, keyOverride) {
  if (typeof plainText !== 'string' || !plainText) {
    throw new Error('Cannot encrypt an empty token');
  }
  const key = getEncryptionKey(keyOverride);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypt a token encrypted by `encryptToken`.
 */
export function decryptToken(payload, keyOverride) {
  if (typeof payload !== 'string' || !payload) {
    return null;
  }
  const parts = payload.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted token format');
  }
  const [ivHex, tagHex, dataHex] = parts;
  const key = getEncryptionKey(keyOverride);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final()
  ]);
  return decrypted.toString('utf8');
}
