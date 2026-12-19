fix(tools): warn when a process watchdog cannot start

Bash sessions and other subprocesses continue to execute commands if their watchdog cannot start, but now emit a Node.js warning that cleanup on parent-process exit is unavailable.
