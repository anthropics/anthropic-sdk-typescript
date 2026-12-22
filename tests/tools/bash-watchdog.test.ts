import type { ChildProcess, SpawnOptions } from 'node:child_process';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { BashSession } from '@anthropic-ai/sdk/tools/agent-toolset/node';

const processes = vi.hoisted(() => ({
  watchdogExecutable: undefined as string | undefined,
  throwOnStart: false,
  children: [] as ChildProcess[],
  closed: [] as Promise<void>[],
}));

vi.mock('node:child_process', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:child_process')>();
  return {
    ...real,
    spawn: (command: string, args: readonly string[] = [], options: SpawnOptions = {}) => {
      if (args.includes('-c') && processes.throwOnStart) throw new Error('fixture failure');
      const child = real.spawn(
        args.includes('-c') ? processes.watchdogExecutable ?? command : command,
        args,
        options,
      );
      processes.children.push(child);
      processes.closed.push(new Promise((resolve) => child.once('close', () => resolve())));
      return child;
    },
  };
});

describe.skipIf(process.platform === 'win32')('bash watchdog startup', () => {
  let directory: string;
  let session: BashSession | undefined;

  beforeEach(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'anthropic-watchdog-'));
    processes.throwOnStart = false;
    processes.watchdogExecutable = undefined;
    processes.children = [];
    processes.closed = [];
  });

  afterEach(async () => {
    session?.close();
    session = undefined;
    await Promise.all(processes.closed);
    await fs.rm(directory, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  test.each(['none', 'event', 'throw'])(
    'watchdog spawn failure=%s does not prevent shell execution',
    async (failure) => {
      const failed = failure !== 'none';
      processes.throwOnStart = failure === 'throw';
      const warning = vi.spyOn(process, 'emitWarning').mockImplementation(() => {});
      if (failed) processes.watchdogExecutable = path.join(directory, 'missing-watchdog');
      session = new BashSession(directory);

      expect(await session.exec('printf watchdog-ok')).toEqual({ output: 'watchdog-ok', exitCode: 0 });
      expect(processes.children).toHaveLength(processes.throwOnStart ? 1 : 2);
      expect(warning).toHaveBeenCalledTimes(failed ? 1 : 0);
      if (failed) {
        expect(warning).toHaveBeenCalledWith(
          expect.stringContaining(
            'Could not start process watchdog; cleanup on parent-process exit is unavailable:',
          ),
        );
        expect(warning).toHaveBeenCalledWith(
          expect.stringContaining(processes.throwOnStart ? 'fixture failure' : 'ENOENT'),
        );
      }

      session.close();
      await Promise.all(processes.closed);
      expect(session.closed).toBe(true);
    },
  );
});
