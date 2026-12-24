import { fromBase64 } from '../../../internal/utils/base64';
import { decodeUTF8 } from '../../../internal/utils/bytes';
import { isObj } from '../../../internal/utils/values';
import type { BetaWorkSecret } from '../../../resources/beta/environments/work';

/** `secret` is URL-safe base64 of JSON. Never log it or the token. */
export function sessionsTokenFromSecret(secret: string | null | undefined): string | null {
  if (!secret) return null;
  let parsed: unknown;
  try {
    const normalized = secret.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    parsed = JSON.parse(decodeUTF8(fromBase64(padded)));
  } catch {
    return null;
  }
  const token = isObj(parsed) ? (parsed as Partial<BetaWorkSecret>).sessions_token : undefined;
  return typeof token === 'string' && token !== '' ? token : null;
}
