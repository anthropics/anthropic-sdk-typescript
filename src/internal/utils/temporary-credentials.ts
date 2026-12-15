const REFRESH_WINDOW_MS = 300_000;
// Neither a timeout nor an abort reaches a lookup, so stop sharing one that stalls.
const PENDING_WINDOW_MS = 10_000;

/** Keeps each profile's credentials until five minutes before they expire. Ones with no expiry aren't kept. */
export class TemporaryCredentialsCache<Credentials extends { expiration?: Date | undefined }> {
  #lookups = new Map<string | null | undefined, { credentials: Promise<Credentials>; reuseUntil: number }>();

  get(profile: string | null | undefined, resolve: () => Promise<Credentials>): Promise<Credentials> {
    const cached = this.#lookups.get(profile);
    if (cached && Date.now() < cached.reuseUntil) {
      return cached.credentials;
    }
    const lookup = { credentials: resolve(), reuseUntil: Date.now() + PENDING_WINDOW_MS };
    this.#lookups.set(profile, lookup);
    lookup.credentials.then(
      ({ expiration }) => {
        lookup.reuseUntil = expiration ? expiration.getTime() - REFRESH_WINDOW_MS : 0;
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
