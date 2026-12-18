fix(tools): stop the `bash` tool's jobs in their own process group too

The output has no control characters or `\r`, and at most 8 MiB of each of stdout and stderr is kept. `PATH` and the loader's variables, such as `LD_LIBRARY_PATH`, lose their empty and relative entries. `new BashSession()` no longer throws if the shell cannot start: `exec` rejects instead. `exec` refuses a `timeoutMs` below 1 or above 2,147,483,647, and a command with half of a surrogate pair.
