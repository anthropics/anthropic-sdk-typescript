refactor(credentials): read credential and config files through the internal file system module

A profile name may now contain any character that a file name may, such as a space. A credentials file is now also refused if others can execute it, or if it belongs to another user who is not root, and `loadCredentials` makes the same checks. A config file is refused if other users can change it. For a file that they cannot read or refuse, `loadConfig` and `loadCredentials` throw a `CredentialsError`. On Deno, a profile needs `--allow-sys=uid`.
`checkCredentialsFileSafety` is no longer exported from `lib/credentials/types`, and the `onSafetyWarning` option is gone.
