fix(credentials): reject expires_in <= 0 from token endpoints to prevent immediate-expiry refresh loops

`Number.isFinite(0)` is true, so `expires_in: 0` passed the guard, wrote `expiresAt = now`, and caused every subsequent request to see an already-expired token and re-trigger a refresh. Added `|| expiresIn <= 0` to the guard in both `user-oauth` and `oidc-federation` providers so a zero (or negative) lifetime is treated as a malformed response.

Also uses `??` instead of `||` when falling back to the previous refresh token in `user-oauth`, so an explicit empty-string token from the server is preserved rather than silently replaced.
