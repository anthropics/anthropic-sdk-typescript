// Substituted for `./node` by the package.json `browser` field.
import { unavailable } from '../secure-fs/unavailable';
import type * as real from './node';

export const SecureProcessError: typeof real.SecureProcessError =
  /* @__PURE__ */ unavailable('SecureProcessError');
export const Programs: typeof real.Programs = /* @__PURE__ */ unavailable('Programs');
export const args: typeof real.args = /* @__PURE__ */ unavailable('args');
export const run: typeof real.run = /* @__PURE__ */ unavailable('run');
export const Session: typeof real.Session = /* @__PURE__ */ unavailable('Session');
