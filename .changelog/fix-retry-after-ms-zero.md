fix(client): treat retry-after-ms: 0 as an immediate retry instead of falling back to default jitter

Previously `retry-after-ms: 0` was parsed correctly but then rejected by the downstream guard (`timeoutMillis > 0`), which fell back to the default exponential-backoff delay (~321–500 ms). Changed the guard to `timeoutMillis >= 0` so a zero value is honored as an instruction to retry immediately.
