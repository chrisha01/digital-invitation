import { createHmac, timingSafeEqual } from 'node:crypto';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TOTP_CONFIG = /^[\t\r\n ]*\{[\t\r\n ]*"[A-Za-z0-9_-]{1,128}"[\t\r\n ]*:[\t\r\n ]*"[A-Z2-7]{32,103}"(?:[\t\r\n ]*,[\t\r\n ]*"[A-Za-z0-9_-]{1,128}"[\t\r\n ]*:[\t\r\n ]*"[A-Z2-7]{32,103}")*[\t\r\n ]*\}[\t\r\n ]*$/;

function decodeBase32(encoded: string): Buffer | null {
  const bytes: number[] = [];
  let value = 0;
  let bits = 0;
  for (const char of encoded) {
    value = (value << 5) | BASE32.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push(value >> bits);
      value &= (1 << bits) - 1;
    }
  }
  // Reject surplus characters or non-zero trailing bits (alternate spellings).
  return encoded.length === Math.ceil(bytes.length * 8 / 5) && value === 0 ? Buffer.from(bytes) : null;
}

/** A narrow JSON object grammar preserves and rejects duplicate member names. */
export function parseAdminTotpSecrets(raw: string | undefined): Map<string, Buffer> | null {
  if (!raw || raw.length > 32_768 || !TOTP_CONFIG.test(raw)) return null;
  const admins = new Map<string, Buffer>();
  const used = new Set<string>();
  for (const [, id, encoded] of raw.matchAll(/"([A-Za-z0-9_-]+)"\s*:\s*"([A-Z2-7]+)"/g)) {
    const secret = decodeBase32(encoded);
    if (!secret || admins.has(id) || used.has(encoded)) return null;
    admins.set(id, secret);
    used.add(encoded);
  }
  return admins;
}

export const TOTP_STEP_SECONDS = 30;
const TOTP_DIGITS = 6;

/** RFC 6238 / RFC 4226: big-endian counter, HMAC-SHA-1, dynamic truncation. */
export function totpAtStep(secret: Buffer, step: number, digits: 6 | 8 = TOTP_DIGITS): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = createHmac('sha1', secret).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const truncated = hmac.readUInt32BE(offset) & 0x7fffffff;
  return String(truncated % 10 ** digits).padStart(digits, '0');
}

export function isAdminTotpCode(code: string): boolean {
  return code.length === TOTP_DIGITS && /^[0-9]+$/.test(code);
}

export function matchingTotpStep(secret: Buffer, code: string, current: number): number | null {
  if (!isAdminTotpCode(code)) return null;
  let match = null;
  const input = Buffer.from(code);
  for (let step = Math.max(0, current - 1); step <= current + 1; step++) {
    if (timingSafeEqual(input, Buffer.from(totpAtStep(secret, step)))) match = step;
  }
  return match;
}
