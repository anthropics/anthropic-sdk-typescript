fix(credentials): use `fetchOptions` for token requests

A proxy or certificate set in `fetchOptions` now also applies when the client signs in with workload identity federation or a profile.
