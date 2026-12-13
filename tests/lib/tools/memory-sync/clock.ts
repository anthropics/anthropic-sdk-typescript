/** Shared fixtures for the memory-sync suite. */

import * as fs from 'node:fs';
import type { MockInstance } from 'vitest';
import type { SessionMemoryStores } from '@anthropic-ai/sdk/tools/agent-toolset/node';

/**
 * Drive one reconcile pass without clock bookkeeping.
 *
 * The public cadence path (`syncIfDue` plus the clock) is exercised
 * by the worker tests; unit tests call the pass directly.
 */
export const runSync = (stores: SessionMemoryStores): Promise<void> => stores.syncAll(false);

/** For one test, lets files in `dir`, whose names are lowercase, be found in any letter case and with a U+2060. */
export function makeDiskLenient(dir: string): void {
  const { lstat, readdir } = fs.promises;
  const onDisk = (file: string) =>
    file.startsWith(dir) ? dir + file.slice(dir.length).toLowerCase().replaceAll('\u2060', '') : file;
  // `realpath` is not lenient here, so neither are the calls that go with it, which ask for no bigints.
  const lenient = (file: string, opts?: fs.StatOptions) => lstat(opts?.bigint ? onDisk(file) : file, opts);
  const spies = [
    vi.spyOn(fs.promises, 'lstat').mockImplementation(lenient as typeof lstat),
    vi
      .spyOn(fs.promises, 'readdir')
      .mockImplementation(((file: string, opts: any) => readdir(onDisk(file), opts)) as typeof readdir),
  ];
  onTestFinished(() => spies.forEach((spy) => spy.mockRestore()));
}

/** For one test, denies the lookups that ask which file `denied` is. */
export function denyLookup(denied: string): void {
  const { lstat } = fs.promises;
  const lookup = async (file: string, opts?: fs.StatOptions) => {
    if (opts?.bigint && file === denied) throw Object.assign(new Error('denied'), { code: 'EACCES' });
    return lstat(file, opts);
  };
  const spy = vi.spyOn(fs.promises, 'lstat').mockImplementation(lookup as typeof lstat);
  onTestFinished(() => spy.mockRestore());
}

/** A settable stand-in for the module's `performance.now`. */
export class Clock {
  now = 0;
  #spy: MockInstance<() => number>;

  constructor() {
    this.#spy = vi.spyOn(performance, 'now').mockImplementation(() => this.now);
  }

  restore(): void {
    this.#spy.mockRestore();
  }
}
