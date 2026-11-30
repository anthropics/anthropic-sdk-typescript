fix(environments): claim a work item before serving it and do not stop items whose lease was lost

- The poller's `autoStop` now sends a force stop.
- `handleItem()` logs a failure instead of throwing it if the lease was lost. `run()` resolves when its signal was aborted.
- Memory files are also uploaded when the session goes idle, and the skills of subagents are downloaded too. Of two skills with one name, the first is kept (was the last).
