import * as unavailable from '../node.browser';
import type * as node from './node';

function load<Name extends keyof typeof node>(name: Name): (typeof node)[Name] {
  return (globalThis as any).process?.getBuiltinModule?.(`node:${name}`) ?? unavailable[name];
}

export const buffer = /* @__PURE__ */ load('buffer');
export const child_process = /* @__PURE__ */ load('child_process');
export const crypto = /* @__PURE__ */ load('crypto');
export const events = /* @__PURE__ */ load('events');
export const fs = /* @__PURE__ */ load('fs');
export const os = /* @__PURE__ */ load('os');
export const path = /* @__PURE__ */ load('path');
export const readline = /* @__PURE__ */ load('readline');
export const stream = /* @__PURE__ */ load('stream');
export const util = /* @__PURE__ */ load('util');
export const worker_threads = /* @__PURE__ */ load('worker_threads');
export const zlib = /* @__PURE__ */ load('zlib');
