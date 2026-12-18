fix(tools): read a skill's zip archive in process

Installing a skill no longer needs `unzip` or `tar`. The installed files are readable only by their owner, and a `skills` directory that is an absolute symlink, or one that leads outside `workdir`, is refused. `extractSkillArchive` takes only zip archives with at most 10,000 files and directories and 1 GiB of content, and `tools/agent-toolset/skills` no longer exports `classifyArchiveListing` and `assertOnlyPlainEntries`.
