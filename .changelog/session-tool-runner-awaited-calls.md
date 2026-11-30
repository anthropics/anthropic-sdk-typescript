fix(tools): run only the session tool calls that the session is waiting on

- The `signal` of a running tool is aborted when the session no longer accepts its result or the runner stops. The tool timeout is 325 seconds (was 120).
- `bash` keeps one shell for each session thread.
- A permanent API error from reading the session, such as the 404 for a deleted session, is thrown.
