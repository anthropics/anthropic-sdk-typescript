import { readEnv } from './env';

const REFRESH_WINDOW_MS = 300_000;
// Neither a timeout nor an abort reaches a lookup, so stop sharing one that stalls.
const PENDING_WINDOW_MS = 10_000;

/** The fields of AWS's `AttributedAwsCredentialIdentity` that the cache reads. */
type AttributedCredentials = { expiration?: Date | undefined; $source?: object | undefined };

/**
 * Keeps each profile's credentials until five minutes before they expire. Ones with no expiry aren't kept,
 * and neither are ones that a named profile fell back to.
 */
export class TemporaryCredentialsCache<Credentials extends AttributedCredentials> {
  #lookups = new Map<string | null | undefined, { credentials: Promise<Credentials>; reuseUntil: number }>();

  get(profile: string | null | undefined, resolve: () => Promise<Credentials>): Promise<Credentials> {
    const cached = this.#lookups.get(profile);
    if (cached && Date.now() < cached.reuseUntil) {
      return cached.credentials;
    }
    const hasNamedProfile = !!(profile || readEnv('AWS_PROFILE'));
    const lookup = { credentials: resolve(), reuseUntil: Date.now() + PENDING_WINDOW_MS };
    this.#lookups.set(profile, lookup);
    lookup.credentials.then(
      (credentials) => {
        // AWS's chain falls back to the machine's role when a profile's `credential_process` fails.
        const isFallback = hasNamedProfile && !isFromProfile(credentials);
        const { expiration } = credentials;
        lookup.reuseUntil = expiration && !isFallback ? expiration.getTime() - REFRESH_WINDOW_MS : 0;
      },
      () => {
        lookup.reuseUntil = 0;
      },
    );
    return lookup.credentials;
  }

  invalidate(): void {
    this.#lookups.clear();
  }
}

const isFromProfile = ({ $source = {} }: AttributedCredentials): boolean =>
  Object.keys($source).some((source) => source.startsWith('CREDENTIALS_PROFILE'));
