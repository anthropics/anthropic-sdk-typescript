fix(tools): keep the agent toolset's file tools in their directories while symlinks change

`read`, `write`, `edit`, `glob` and `grep` now refuse a path through an absolute symlink, and a name with a control or text-direction character. Relative symlinks that stay inside `workdir`, or inside one of `allowedRoots`, still work. `write` no longer creates a missing directory of `allowedRoots`. The module `tools/agent-toolset/fs-util` is gone.
