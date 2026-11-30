feat(tools): add `maxConcurrentCalls` to the session tool runner and the environment worker

With a value above 1, or `null` for no limit, the calls of different session threads run concurrently. Calls still run one at a time by default.
