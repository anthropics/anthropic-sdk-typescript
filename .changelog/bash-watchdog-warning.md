fix(tools): warn when the bash watchdog cannot start

Bash sessions continue to execute commands if their watchdog cannot start, but now emit a Node.js warning that cleanup on parent-process exit is unavailable.
