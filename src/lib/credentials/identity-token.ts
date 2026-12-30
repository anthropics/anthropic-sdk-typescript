import { AnthropicError } from '../../core/error';
import { decodeUTF8 } from '../../internal/utils/bytes';
import type { IdentityTokenProvider } from './types';

/**
 * Reads a JWT from a file on every call. Supports automatic rotation
 * (e.g. Kubernetes projected service-account tokens).
 */
export function identityTokenFromFile(path: string): IdentityTokenProvider {
  if (!path) {
    throw new AnthropicError('Identity token file path is empty');
  }

  return async () => {
    const { readUncheckedFile, TrustedPath } = await import('../../internal/secure-fs/node');
    let content: Uint8Array | undefined;
    try {
      content = await readUncheckedFile(TrustedPath.trust(path));
    } catch (err) {
      throw new AnthropicError(`Failed to read identity token file at ${path}: ${err}`);
    }
    if (!content) {
      throw new AnthropicError(`Failed to read identity token file at ${path}: it does not exist`);
    }
    const token = decodeUTF8(content).trim();
    if (!token) {
      throw new AnthropicError(`Identity token file at ${path} is empty`);
    }
    return token;
  };
}

/**
 * Wraps a static JWT string as an {@link IdentityTokenProvider}.
 */
export function identityTokenFromValue(token: string): IdentityTokenProvider {
  if (!token) {
    throw new AnthropicError('Identity token value is empty');
  }
  return () => token;
}
