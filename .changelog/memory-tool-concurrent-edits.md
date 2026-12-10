fix(tools): keep every edit when memory tool calls run at the same time

`BetaLocalFilesystemMemoryTool` now runs `create`, `str_replace`, `insert`, `delete` and `rename` one at a time, in the order they were called.
