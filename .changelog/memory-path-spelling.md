fix(environments): protect memory folders and read-only directories from paths with another spelling

Some disks find a file under several spellings of its name. The macOS default ignores letter case, for example. A `write` or `edit` now fails for a path that the disk puts in a memory folder or in one of `readOnlyRoots` under another spelling. While one of those folders cannot be looked up, every `write` and `edit` fails. On a disk that ignores letter case, a write to `NOTE.md` updates the memory `note.md`.

On an HFS+ disk, the lookup of `rg` and the `downloadDir` check of `BetaNodeFilePolicy` now also recognize a directory by a name that differs only in characters that the disk ignores.
