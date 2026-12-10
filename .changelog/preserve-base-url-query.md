fix(client): preserve base URL query parameters when appending request paths

Request paths are appended to the URL pathname so custom service mounts and base URL query parameters stay separate. Repeated query names, empty values and encoded spelling are preserved unless a path, default or per-request query parameter explicitly overrides them. Existing query override precedence and parameter serialization are retained; no public API or runtime dependency is added.
