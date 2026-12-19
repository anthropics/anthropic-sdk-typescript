/**
 * Where code under `src/` gets Node built-ins (eslint enforces this). Other runtimes get stand-ins that throw on
 * use, through the package.json `browser` field or, because this imports by package name, `exports` conditions.
 */
export {
  buffer,
  child_process,
  crypto,
  events,
  fs,
  os,
  path,
  readline,
  stream,
  util,
  worker_threads,
  zlib,
} from '@anthropic-ai/sdk/internal/builtins/node';
