import type { Worker, WorkerOptions } from 'node:worker_threads';
import { spawn, spawnSync } from 'node:child_process';
import { getEventListeners } from 'node:events';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import {
  resolvePath,
  betaAgentToolset20260401,
  betaBashTool,
  betaReadTool,
  betaWriteTool,
  betaEditTool,
  betaGlobTool,
  betaGrepTool,
  BashSession,
  BashTimeoutError,
  type AgentToolContext,
} from '@anthropic-ai/sdk/tools/agent-toolset/node';
import { AnthropicError } from '@anthropic-ai/sdk';
import type { BetaRunnableTool } from '@anthropic-ai/sdk/lib/tools/BetaRunnableTool';
import { ToolError } from '@anthropic-ai/sdk/lib/tools/ToolError';
import { denyLookup } from '../lib/tools/memory-sync/clock';

// Real workers, whose program a test can replace, or whose construction it can make fail.
const workers = vi.hoisted(() => ({
  spawned: [] as Worker[],
  options: undefined as WorkerOptions | undefined,
  messages: 0,
  onSpawn: undefined as ((source: string | URL) => string) | undefined,
}));

vi.mock('node:worker_threads', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:worker_threads')>();
  class SpyWorker extends real.Worker {
    constructor(source: string | URL, options?: WorkerOptions) {
      super(workers.onSpawn?.(source) ?? source, options);
      workers.options = options;
      workers.spawned.push(this);
      this.on('message', () => workers.messages++);
    }
  }
  return { ...real, Worker: SpyWorker };
});

function tmpdir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'runner-test-'));
}

const testPosix = process.platform === 'win32' ? test.skip : test;
const describePosix = process.platform === 'win32' ? describe.skip : describe;

async function withNoFilesLeft(run: () => Promise<void>): Promise<void> {
  const limit = (...args: string[]) =>
    spawnSync('prlimit', [`--pid=${process.pid}`, ...args], { encoding: 'utf8' }).stdout.trim();
  const before = limit('--nofile', '--output=SOFT', '--noheadings');
  limit('--nofile=1024:');
  const files: number[] = [];
  try {
    expect(() => {
      while (true) files.push(fs.openSync('/dev/null', 'r'));
    }).toThrow(/EMFILE/);
    await run();
  } finally {
    files.forEach((file) => fs.closeSync(file));
    limit(`--nofile=${before}:`);
  }
}

// A cycle of symlinks (which `realpath` cannot resolve) must be
// rejected at resolve time — never spin, never fall back to the unresolved
// path, and never let a lexical `..` after the loop reach an outside file.
describePosix('canonicalize symlink-loop bound', () => {
  let dir: string;
  let outside: string;
  const FIXTURE = ['L', 'evil_link', 'loop_a', 'loop_b', 'self'];
  beforeEach(() => {
    dir = tmpdir();
    outside = tmpdir();
    fs.writeFileSync(path.join(outside, 'secret.txt'), 'SECRET');
    fs.symlinkSync(path.join(dir, 'loop_b'), path.join(dir, 'loop_a'));
    fs.symlinkSync(path.join(dir, 'loop_a'), path.join(dir, 'loop_b'));
    fs.symlinkSync('self', path.join(dir, 'self'));
    fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(dir, 'evil_link'));
    fs.symlinkSync('loop_a/../evil_link', path.join(dir, 'L'));
  });
  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  });

  for (const p of ['loop_a', 'loop_a/child.txt', 'self', 'self/x']) {
    test(`resolvePath(${JSON.stringify(p)}) rejects with the loop error and no host path`, async () => {
      const err = await resolvePath({ workdir: dir }, p).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ToolError);
      expect((err as Error).message).toBe(`path ${JSON.stringify(p)}: too many levels of symbolic links`);
      expect((err as Error).message).not.toContain(dir);
    }, 2000);
  }

  test('a lexical .. after a looping component is collapsed first, so the escape is still caught', async () => {
    await expect(resolvePath({ workdir: dir }, 'loop_a/../evil_link')).rejects.toThrow(
      /is outside the session's working directory/,
    );
    await expect(resolvePath({ workdir: dir }, 'self/../evil_link')).rejects.toThrow(
      /is outside the session's working directory/,
    );
    await expect(resolvePath({ workdir: dir }, 'L')).rejects.toThrow(
      /too many levels of symbolic links|is outside the session's working directory/,
    );
  });

  test('read of a looping path reports the loop and never returns outside content', async () => {
    const read = betaReadTool({ workdir: dir });
    await expect(read.run({ file_path: 'loop_a' })).rejects.toThrow(
      new ToolError('read: path "loop_a": too many levels of symbolic links'),
    );
    for (const p of ['loop_a/../evil_link', 'L']) {
      const err = await Promise.resolve(read.run({ file_path: p })).then(
        (out) => new Error(`unexpectedly read ${String(out).length} bytes`),
        (e: unknown) => e,
      );
      expect(err).toBeInstanceOf(ToolError);
      expect((err as Error).message).not.toContain('SECRET');
    }
  });

  test('write under a looping path is rejected before anything is created', async () => {
    await expect(
      betaWriteTool({ workdir: dir }).run({ file_path: 'loop_a/child.txt', content: 'x' }),
    ).rejects.toThrow(/too many levels of symbolic links/);
    expect(fs.readdirSync(dir).sort()).toEqual(FIXTURE);
  });

  test('glob silently drops looping entries and still lists regular files', async () => {
    fs.writeFileSync(path.join(dir, 'ok.txt'), 'ok');
    const out = await betaGlobTool({ workdir: dir }).run({ pattern: '*' });
    expect(String(out).split('\n')).toEqual([path.join(dir, 'ok.txt')]);
  });
});

describePosix('resolvePath symlink regressions', () => {
  let dir: string;
  let outside: string;
  beforeEach(() => {
    dir = tmpdir();
    outside = tmpdir();
    fs.writeFileSync(path.join(outside, 'secret.txt'), 'SECRET');
  });
  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  });

  test('write through a dangling in-workdir symlink creates the target and its missing parents', async () => {
    fs.symlinkSync(path.join(dir, 'newdir', 'f.txt'), path.join(dir, 'd'));
    await betaWriteTool({ workdir: dir }).run({ file_path: 'd', content: 'via-link' });
    expect(fs.readFileSync(path.join(dir, 'newdir', 'f.txt'), 'utf8')).toBe('via-link');
  });

  test('read follows a short in-workdir symlink chain to its final target', async () => {
    fs.writeFileSync(path.join(dir, 'real.txt'), 'chained');
    fs.symlinkSync('real.txt', path.join(dir, 'c2'));
    fs.symlinkSync('c2', path.join(dir, 'c1'));
    fs.symlinkSync('c1', path.join(dir, 'c0'));
    expect(await betaReadTool({ workdir: dir }).run({ file_path: 'c0' })).toBe('chained');
  });

  test('live and dangling symlinks pointing outside the workdir are both rejected', async () => {
    fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(dir, 'out'));
    fs.symlinkSync(path.join(outside, 'nope'), path.join(dir, 'dangle_out'));
    await expect(resolvePath({ workdir: dir }, 'out')).rejects.toThrow(
      /is outside the session's working directory/,
    );
    await expect(resolvePath({ workdir: dir }, 'dangle_out')).rejects.toThrow(
      /is outside the session's working directory/,
    );
  });

  describe('a symlink to a missing path, followed by more components', () => {
    beforeEach(() => {
      fs.mkdirSync(path.join(dir, 'deep', 'dir'), { recursive: true });
      fs.mkdirSync(path.join(dir, 't'));
      fs.symlinkSync('deep/dir', path.join(dir, 's'));
      fs.symlinkSync('../t', path.join(dir, 'deep', 'dir', 'relative'));
      fs.symlinkSync('s/../t', path.join(dir, 'spelled'));
      fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(dir, 't', 'leaf'));
      fs.symlinkSync(outside, path.join(dir, 't', 'd'));
    });

    test.each(['leaf', 'd/new.txt'])(
      "s/relative/%s takes the link's target from the directory that holds the link",
      async (rest) => {
        expect(await resolvePath({ workdir: dir }, `s/relative/${rest}`)).toBe(
          path.join(fs.realpathSync(dir), 'deep', 't', rest),
        );
      },
    );

    test.each(['leaf', 'd/new.txt', 'd/missing/new.txt'])(
      'spelled/%s follows the symlinks that come after the link',
      async (rest) => {
        await expect(resolvePath({ workdir: dir }, `spelled/${rest}`)).rejects.toThrow(
          /is outside the session's working directory/,
        );
      },
    );

    test.each(['spelled', 's/relative'])('the file tools stay in the workdir through %s', async (link) => {
      const ctx = { workdir: dir };
      const runs = [
        () => betaReadTool(ctx).run({ file_path: `${link}/leaf` }),
        () => betaEditTool(ctx).run({ file_path: `${link}/leaf`, old_string: 'SECRET', new_string: 'x' }),
        () => betaGrepTool(ctx).run({ pattern: 'SECRET', path: `${link}/leaf` }),
        () => betaGrepTool(ctx).run({ pattern: 'SECRET', path: `${link}/d` }),
        () => betaGlobTool(ctx).run({ pattern: '*', path: `${link}/d` }),
        () => betaWriteTool(ctx).run({ file_path: `${link}/leaf`, content: 'x' }),
        () => betaWriteTool(ctx).run({ file_path: `${link}/d/new.txt`, content: 'x' }),
      ];
      for (const run of runs) {
        expect(await Promise.resolve().then(run).then(String, String)).not.toMatch(/secret/i);
      }
      expect(fs.readdirSync(outside)).toEqual(['secret.txt']);
      expect(fs.readFileSync(path.join(outside, 'secret.txt'), 'utf8')).toBe('SECRET');
    });
  });

  test('an unreadable directory is reported as permission denied without the host path', async () => {
    if (process.getuid?.() === 0) return;
    fs.mkdirSync(path.join(dir, 'noperm'), { mode: 0o000 });
    try {
      const err = await Promise.resolve(betaReadTool({ workdir: dir }).run({ file_path: 'noperm/x' })).catch(
        (e: unknown) => e,
      );
      expect(err).toBeInstanceOf(ToolError);
      expect((err as Error).message).toBe('read: path "noperm/x": permission denied');
    } finally {
      fs.chmodSync(path.join(dir, 'noperm'), 0o755);
    }
  });
});

describe('betaAgentToolset20260401', () => {
  test('returns the agent_toolset_20260401 tool list as BetaRunnableTool objects so it can be filtered or extended', () => {
    const tools = betaAgentToolset20260401({ workdir: '.' });
    expect(tools.map((t) => t.name)).toEqual(['bash', 'read', 'write', 'edit', 'glob', 'grep']);
    for (const t of tools) {
      expect(typeof t.run).toBe('function');
      expect(typeof t.parse).toBe('function');
      expect(t.type).toBe('custom');
    }
  });
});

describe('resolvePath', () => {
  const root = '/tmp/work';
  const cases: { description: string; env: AgentToolContext; p: string; want?: string; wantErr?: RegExp }[] =
    [
      {
        description: 'relative path under workdir resolves to an absolute child of the workdir',
        env: { workdir: root },
        p: 'a/b.txt',
        want: path.resolve(root, 'a/b.txt'),
      },
      {
        description: 'dot-dot that escapes the workdir is rejected',
        env: { workdir: root },
        p: '../etc/passwd',
        wantErr: /is outside the session's working directory/,
      },
      {
        description: 'absolute path outside workdir is rejected',
        env: { workdir: root },
        p: '/etc/passwd',
        wantErr: /is outside the session's working directory/,
      },
      {
        description: 'absolute path inside workdir is permitted by default',
        env: { workdir: root },
        p: path.resolve(root, 'a.txt'),
        want: path.resolve(root, 'a.txt'),
      },
      {
        description: 'absolute path naming the workdir itself is permitted',
        env: { workdir: root },
        p: root,
        want: root,
      },
      {
        description: 'sibling directory with a shared prefix (work vs workdir2) is correctly rejected',
        env: { workdir: '/tmp/work' },
        p: '../work2/file',
        wantErr: /is outside the session's working directory/,
      },
      {
        description: 'dot-dot that stays inside the workdir after normalisation is permitted',
        env: { workdir: root },
        p: 'a/../b.txt',
        want: path.resolve(root, 'b.txt'),
      },
    ];

  for (const tc of cases) {
    test(tc.description, async () => {
      if (tc.wantErr) {
        await expect(resolvePath(tc.env, tc.p)).rejects.toThrow(tc.wantErr);
      } else {
        await expect(resolvePath(tc.env, tc.p)).resolves.toEqual(tc.want);
      }
    });
  }
});

describe('resolvePath with allowedRoots', () => {
  let tmp: string;
  let work: string;
  let mount: string;
  const OUTSIDE_ALL = /outside the session's working directory and its other permitted directories/;

  beforeEach(() => {
    tmp = fs.realpathSync(tmpdir());
    work = path.join(tmp, 'work');
    mount = path.join(tmp, 'mount');
    fs.mkdirSync(work);
    fs.mkdirSync(mount);
  });
  afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

  test('a path under an allowed root is accepted, by absolute path', async () => {
    const ctx: AgentToolContext = { workdir: work, allowedRoots: [mount] };
    await expect(resolvePath(ctx, path.join(mount, 'note.md'))).resolves.toBe(path.join(mount, 'note.md'));
    await expect(resolvePath(ctx, 'inside.txt')).resolves.toBe(path.join(work, 'inside.txt'));
  });

  test('a path outside the workdir and every allowed root is rejected with the long message', async () => {
    const ctx: AgentToolContext = { workdir: work, allowedRoots: [mount] };
    await expect(resolvePath(ctx, path.join(tmp, 'elsewhere', 'x'))).rejects.toThrow(OUTSIDE_ALL);
    await expect(resolvePath(ctx, '../elsewhere/x')).rejects.toThrow(OUTSIDE_ALL);
  });

  test('without allowedRoots the message names only the working directory', async () => {
    const err = await resolvePath({ workdir: work }, path.join(mount, 'note.md')).catch((e: Error) => e);
    expect(String(err)).toMatch(/is outside the session's working directory/);
    expect(String(err)).not.toMatch(/other permitted directories/);
  });

  testPosix('a symlink out of an allowed root is rejected', async () => {
    fs.symlinkSync('/etc/passwd', path.join(mount, 'leak'));
    const ctx: AgentToolContext = { workdir: work, allowedRoots: [mount] };
    await expect(resolvePath(ctx, path.join(mount, 'leak'))).rejects.toThrow(OUTSIDE_ALL);
  });

  testPosix('an allowed root under a symlinked ancestor is reachable, existing or not', async () => {
    const real = path.join(tmp, 'real');
    const via = path.join(tmp, 'via');
    fs.mkdirSync(path.join(real, 'store'), { recursive: true });
    fs.symlinkSync(real, via, 'dir');
    const ctx: AgentToolContext = {
      workdir: work,
      allowedRoots: [path.join(via, 'store'), path.join(via, 'newstore')],
    };
    await expect(resolvePath(ctx, path.join(via, 'store', 'a.md'))).resolves.toBe(
      path.join(real, 'store', 'a.md'),
    );
    await expect(resolvePath(ctx, path.join(via, 'newstore', 'b.md'))).resolves.toBe(
      path.join(real, 'newstore', 'b.md'),
    );
  });
});

describe('unrestrictedPaths deprecation', () => {
  const factories = {
    betaAgentToolset20260401,
    betaBashTool,
    betaReadTool,
    betaWriteTool,
    betaEditTool,
    betaGlobTool,
    betaGrepTool,
  };
  const GUIDANCE = /unrestrictedPaths[\s\S]*is no longer supported[\s\S]*allowedRoots/;
  const cases = Object.entries(factories).flatMap(([name, factory]) =>
    [true, false].map((value) => [name, value, factory] as const),
  );

  test.each(cases)('%s rejects unrestrictedPaths=%s with guidance', (_name, value, factory) => {
    const construct = () => factory({ workdir: '/tmp/work', unrestrictedPaths: value });
    expect(construct).toThrow(AnthropicError);
    expect(construct).toThrow(GUIDANCE);
  });

  test('resolvePath rejects a context still carrying unrestrictedPaths, including one mutated after construction', async () => {
    await expect(resolvePath({ workdir: '/tmp/work', unrestrictedPaths: true }, 'a')).rejects.toThrow(
      GUIDANCE,
    );
    const ctx: AgentToolContext = { workdir: '/tmp/work' };
    const read = betaReadTool(ctx);
    ctx.unrestrictedPaths = false;
    await expect(read.run({ file_path: 'a.txt' })).rejects.toThrow(GUIDANCE);
  });

  test('nothing reads unrestrictedPaths except the deprecation guard', () => {
    const repo = path.resolve(__dirname, '..', '..');
    for (const rel of [
      'src/tools/agent-toolset/node.ts',
      'src/tools/agent-toolset/fs-util.ts',
      'src/lib/environments/worker.ts',
      'src/resources/beta/environments/work.ts',
    ]) {
      const source = fs.readFileSync(path.join(repo, rel), 'utf8');
      const reads = source.match(/\b[a-z_$][\w$]*\.unrestrictedPaths\b/g) ?? [];
      const guarded =
        source.match(
          /rejectUnrestrictedPaths\(\s*[a-z_$][\w$]*\.unrestrictedPaths\s*\)|[a-z_$][\w$]*\.unrestrictedPaths !== undefined\b/g,
        ) ?? [];
      expect({ rel, reads: reads.length }).toEqual({ rel, reads: guarded.length });
    }
  });
});

describe('fs tools (read/write/edit)', () => {
  let dir: string;
  let env: AgentToolContext;

  beforeEach(() => {
    dir = tmpdir();
    env = { workdir: dir };
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  test('write creates a file then read returns its content verbatim', async () => {
    await betaWriteTool(env).run({ file_path: 'a.txt', content: 'hello' });
    const out = await betaReadTool(env).run({ file_path: 'a.txt' });
    expect(out).toBe('hello');
  });

  test('write under many not-yet-existing directories succeeds because only symlink hops are capped', async () => {
    const rel = path.join(...Array.from({ length: 50 }, (_, i) => `d${i}`), 'f.txt');
    await betaWriteTool(env).run({ file_path: rel, content: 'deep' });
    expect(fs.readFileSync(path.join(dir, rel), 'utf8')).toBe('deep');
  });

  test('read with view_range returns the 1-indexed inclusive line slice', async () => {
    fs.writeFileSync(path.join(dir, 'f.txt'), 'a\nb\nc\nd\n');
    const out = await betaReadTool(env).run({ file_path: 'f.txt', view_range: [2, 3] });
    expect(out).toBe('b\nc');
  });

  const viewRangeCases: { description: string; view_range: number[]; want: string }[] = [
    { description: 'an inverted range yields an empty result, not an error', view_range: [3, 1], want: '' },
    { description: 'an empty range reads the whole file', view_range: [], want: 'line1\nline2\nline3' },
    { description: 'a single-line range', view_range: [2, 2], want: 'line2' },
    { description: 'a non-positive end line reads to EOF', view_range: [2, 0], want: 'line2\nline3' },
    { description: 'a start line past EOF yields an empty result', view_range: [10, 12], want: '' },
  ];
  for (const tc of viewRangeCases) {
    test(`read view_range ${JSON.stringify(tc.view_range)}: ${tc.description}`, async () => {
      fs.writeFileSync(path.join(dir, 'a.txt'), 'line1\nline2\nline3');
      expect(await betaReadTool(env).run({ file_path: 'a.txt', view_range: tc.view_range })).toBe(tc.want);
    });
  }

  test('read view_range with the wrong arity is rejected', async () => {
    fs.writeFileSync(path.join(dir, 'a.txt'), 'line1\nline2\nline3');
    await expect(betaReadTool(env).run({ file_path: 'a.txt', view_range: [2] })).rejects.toThrow(
      'read: view_range must be [start_line, end_line]',
    );
  });

  // 18 bytes against a 16-byte cap: the whole file is over the cap, so a
  // view_range read streams it and caps only the selected lines.
  const viewRangeOverCapCases: { description: string; view_range: number[]; want: string }[] = [
    { description: 'a single-line range', view_range: [2, 2], want: 'line2' },
    {
      description: 'a non-positive end line reads to EOF and keeps the trailing newline',
      view_range: [2, 0],
      want: 'line2\nline3\n',
    },
    { description: 'an inverted range yields an empty result, not an error', view_range: [3, 1], want: '' },
    { description: 'a start line past EOF yields an empty result', view_range: [10, 12], want: '' },
  ];
  for (const tc of viewRangeOverCapCases) {
    test(`read view_range ${JSON.stringify(tc.view_range)} of a file over the size cap: ${
      tc.description
    }`, async () => {
      fs.writeFileSync(path.join(dir, 'a.txt'), 'line1\nline2\nline3\n');
      expect(
        await betaReadTool({ workdir: dir, maxFileBytes: 16 }).run({
          file_path: 'a.txt',
          view_range: tc.view_range,
        }),
      ).toBe(tc.want);
    });
  }

  test('read view_range of a file over the size cap refuses a slice that itself exceeds the cap', async () => {
    fs.writeFileSync(path.join(dir, 'a.txt'), 'line1\nline2\nline3\n');
    const err = await Promise.resolve(
      betaReadTool({ workdir: dir, maxFileBytes: 16 }).run({ file_path: 'a.txt', view_range: [1, 3] }),
    ).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ToolError);
    expect((err as Error).message).toMatch(/exceeds .*limit/);
    expect((err as Error).message).toContain('Narrow the view_range');
    expect((err as Error).message).not.toContain('bash');
  });

  test('read view_range of a file over the size cap explains when a single line alone exceeds the cap', async () => {
    fs.writeFileSync(path.join(dir, 'a.txt'), 'x'.repeat(100) + '\nok\n');
    const read = betaReadTool({ workdir: dir, maxFileBytes: 16 });
    const err = await Promise.resolve(read.run({ file_path: 'a.txt', view_range: [1, 1] })).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(ToolError);
    expect((err as Error).message).toContain('cannot return part of a line');
    expect((err as Error).message).not.toContain('bash');
    expect(await read.run({ file_path: 'a.txt', view_range: [2, 2] })).toBe('ok');
  });

  test('read view_range of a file over the size cap returns exact lines across stream chunk boundaries', async () => {
    const rows = Array.from({ length: 5000 }, (_, i) => `row${String(i).padStart(4, '0')}` + '-'.repeat(90));
    fs.writeFileSync(path.join(dir, 'big.txt'), rows.join('\n') + '\n');
    const out = await betaReadTool(env).run({ file_path: 'big.txt', view_range: [1000, 1002] });
    expect(out).toBe(rows.slice(999, 1002).join('\n'));
  });

  test('read view_range with the wrong arity is rejected before the size cap is considered', async () => {
    fs.writeFileSync(path.join(dir, 'a.txt'), 'line1\nline2\nline3\n');
    await expect(
      betaReadTool({ workdir: dir, maxFileBytes: 16 }).run({ file_path: 'a.txt', view_range: [2] }),
    ).rejects.toThrow('read: view_range must be [start_line, end_line]');
  });

  test('read of a missing file throws ToolError so the dispatcher reports is_error', async () => {
    await expect(betaReadTool(env).run({ file_path: 'nope.txt' })).rejects.toThrow(/ENOENT|no such file/);
  });

  test('read preserves CRLF line endings', async () => {
    fs.writeFileSync(path.join(dir, 'crlf.txt'), Buffer.from('line1\r\nline2\r\nline3\r\n'));
    expect(await betaReadTool(env).run({ file_path: 'crlf.txt' })).toBe('line1\r\nline2\r\nline3\r\n');
    expect(await betaReadTool(env).run({ file_path: 'crlf.txt', view_range: [1, 2] })).toBe(
      'line1\r\nline2\r',
    );
  });

  test('read preserves lone CR', async () => {
    fs.writeFileSync(path.join(dir, 'cr.txt'), Buffer.from('a\rb\rc\r'));
    expect(await betaReadTool(env).run({ file_path: 'cr.txt' })).toBe('a\rb\rc\r');
    // A lone CR is not a line separator, so the file is a single line and line 2 is empty.
    expect(await betaReadTool(env).run({ file_path: 'cr.txt', view_range: [2, 2] })).toBe('');
  });

  test('edit with a unique old_string performs exactly one replacement', async () => {
    fs.writeFileSync(path.join(dir, 'f.txt'), 'foo bar foo');
    await betaEditTool(env).run({ file_path: 'f.txt', old_string: 'bar', new_string: 'BAZ' });
    expect(fs.readFileSync(path.join(dir, 'f.txt'), 'utf8')).toBe('foo BAZ foo');
  });

  test('edit refuses a non-unique old_string when replace_all is not set', async () => {
    fs.writeFileSync(path.join(dir, 'f.txt'), 'foo bar foo');
    await expect(
      betaEditTool(env).run({ file_path: 'f.txt', old_string: 'foo', new_string: 'X' }),
    ).rejects.toThrow(/appears 2 times/);
  });

  test('edit with replace_all replaces every occurrence', async () => {
    fs.writeFileSync(path.join(dir, 'f.txt'), 'a a a');
    await betaEditTool(env).run({ file_path: 'f.txt', old_string: 'a', new_string: 'b', replace_all: true });
    expect(fs.readFileSync(path.join(dir, 'f.txt'), 'utf8')).toBe('b b b');
  });

  test('edit inserts new_string literally instead of expanding $& / $1 replacement patterns', async () => {
    fs.writeFileSync(path.join(dir, 'f.txt'), 'echo NAME');
    await betaEditTool(env).run({ file_path: 'f.txt', old_string: 'NAME', new_string: '$&_$1_${HOME}' });
    expect(fs.readFileSync(path.join(dir, 'f.txt'), 'utf8')).toBe('echo $&_$1_${HOME}');
  });

  test('edit with replace_all also inserts $-containing new_string literally', async () => {
    fs.writeFileSync(path.join(dir, 'f.txt'), 'X X');
    await betaEditTool(env).run({ file_path: 'f.txt', old_string: 'X', new_string: '$`', replace_all: true });
    expect(fs.readFileSync(path.join(dir, 'f.txt'), 'utf8')).toBe('$` $`');
  });

  test('edit preserves CRLF line endings', async () => {
    fs.writeFileSync(path.join(dir, 'crlf.txt'), Buffer.from('line1\r\nline2\r\nline3\r\n'));
    await betaEditTool(env).run({ file_path: 'crlf.txt', old_string: 'line2', new_string: 'LINE2' });
    expect(fs.readFileSync(path.join(dir, 'crlf.txt'))).toEqual(Buffer.from('line1\r\nLINE2\r\nline3\r\n'));
  });

  test.each([
    ['Latin-1', Buffer.from('greeting=Grüße\nretries=1\n', 'latin1')],
    ['UTF-16', Buffer.from('\ufeffretries=1\n', 'utf16le')],
  ])('edit refuses a %s file and leaves its bytes unchanged', async (_encoding, bytes) => {
    fs.writeFileSync(path.join(dir, 'f.txt'), bytes);

    const err = await Promise.resolve(
      betaEditTool(env).run({ file_path: 'f.txt', old_string: '1', new_string: '3' }),
    ).catch((e: unknown) => e);

    expect(err).toBeInstanceOf(ToolError);
    expect((err as Error).message).toBe('edit: f.txt: not valid UTF-8 text (cannot edit binary files)');
    expect(fs.readFileSync(path.join(dir, 'f.txt'))).toEqual(bytes);
  });

  test.each([
    ['accented text', 'greeting=Grüße\n'],
    ['a byte order mark', '\ufeff'],
    ['a replacement character', '\ufffd\n'],
  ])('edit keeps %s in a UTF-8 file', async (_content, prefix) => {
    fs.writeFileSync(path.join(dir, 'f.txt'), `${prefix}retries=1\n`);

    await betaEditTool(env).run({ file_path: 'f.txt', old_string: '1', new_string: '3' });

    expect(fs.readFileSync(path.join(dir, 'f.txt'))).toEqual(Buffer.from(`${prefix}retries=3\n`));
  });

  test('read refuses a file over the size cap so a huge file cannot OOM the runner', async () => {
    fs.writeFileSync(path.join(dir, 'big.txt'), Buffer.alloc(110_001, 'a'));
    const err = await Promise.resolve(betaReadTool(env).run({ file_path: 'big.txt' })).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(ToolError);
    expect((err as Error).message).toMatch(/exceeds .*limit/);
    expect((err as Error).message).toContain('view_range');
    expect((err as Error).message).not.toContain('bash');
  });

  test('read refuses a directory so it cannot dump a Dirent listing as bytes', async () => {
    fs.mkdirSync(path.join(dir, 'sub'));
    await expect(betaReadTool(env).run({ file_path: 'sub' })).rejects.toThrow(/not a regular file/);
  });

  test('edit refuses a file over the size cap so a huge file cannot OOM the runner', async () => {
    fs.writeFileSync(path.join(dir, 'big.txt'), Buffer.alloc(257 * 1024, 'a'));
    const err = await Promise.resolve(
      betaEditTool(env).run({ file_path: 'big.txt', old_string: 'a', new_string: 'b' }),
    ).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ToolError);
    expect((err as Error).message).toMatch(/exceeds .*limit/);
    expect((err as Error).message).not.toContain('bash');
  });

  test('edit refuses a directory so a non-regular path cannot hang or be misread', async () => {
    fs.mkdirSync(path.join(dir, 'sub'));
    await expect(
      betaEditTool(env).run({ file_path: 'sub', old_string: 'a', new_string: 'b' }),
    ).rejects.toThrow(/not a regular file/);
  });

  test('edit accepts a file that is over the default cap of read', async () => {
    fs.writeFileSync(path.join(dir, 'f.txt'), 'OLD' + 'a'.repeat(200_000));
    await betaEditTool(env).run({ file_path: 'f.txt', old_string: 'OLD', new_string: 'NEW' });
    expect(fs.readFileSync(path.join(dir, 'f.txt'), 'utf8').startsWith('NEW')).toBe(true);
  });

  test('edit still works on a normal file under the size cap', async () => {
    fs.writeFileSync(path.join(dir, 'ok.txt'), 'foo bar');
    await betaEditTool(env).run({ file_path: 'ok.txt', old_string: 'bar', new_string: 'baz' });
    expect(fs.readFileSync(path.join(dir, 'ok.txt'), 'utf8')).toBe('foo baz');
  });

  test('edit honours a custom maxFileBytes below the file size', async () => {
    fs.writeFileSync(path.join(dir, 'f.txt'), 'OLD' + 'a'.repeat(2000));
    const err = await Promise.resolve(
      betaEditTool({ workdir: dir, maxFileBytes: 1024 }).run({
        file_path: 'f.txt',
        old_string: 'OLD',
        new_string: 'NEW',
      }),
    ).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ToolError);
    expect((err as Error).message).toMatch(/exceeds .*limit/);
    expect((err as Error).message).not.toContain('bash');
  });

  test('edit allows a file over the default cap when maxFileBytes is raised', async () => {
    fs.writeFileSync(path.join(dir, 'f.txt'), 'OLD' + 'a'.repeat(257 * 1024));
    await betaEditTool({ workdir: dir, maxFileBytes: 512 * 1024 }).run({
      file_path: 'f.txt',
      old_string: 'OLD',
      new_string: 'NEW',
    });
    expect(fs.readFileSync(path.join(dir, 'f.txt'), 'utf8').startsWith('NEW')).toBe(true);
  });

  test('edit allows an oversized file when maxFileBytes is null (uncapped)', async () => {
    fs.writeFileSync(path.join(dir, 'f.txt'), 'OLD' + 'a'.repeat(257 * 1024));
    await betaEditTool({ workdir: dir, maxFileBytes: null }).run({
      file_path: 'f.txt',
      old_string: 'OLD',
      new_string: 'NEW',
    });
    expect(fs.readFileSync(path.join(dir, 'f.txt'), 'utf8').startsWith('NEW')).toBe(true);
  });

  test.each([
    [
      'one byte over a custom cap',
      { maxFileBytes: 11 },
      'é-é-',
      'ééb',
      'edit: 2 replacements would make f.txt 12 bytes, exceeds 11-byte limit.',
    ],
    ['over the default cap', {}, 'é'.repeat(512), 'b'.repeat(513), 'exceeds 262144-byte limit'],
    [
      'too long to build as a string',
      {},
      'é'.repeat(2 ** 17),
      'b'.repeat(2 ** 13),
      'exceeds 262144-byte limit',
    ],
  ])('edit with replace_all refuses a result %s', async (_, cap, seed, new_string, message) => {
    fs.writeFileSync(path.join(dir, 'f.txt'), seed);

    await expect(
      betaEditTool({ workdir: dir, ...cap }).run({
        file_path: 'f.txt',
        old_string: 'é',
        new_string,
        replace_all: true,
      }),
    ).rejects.toThrow(message);

    expect(fs.readFileSync(path.join(dir, 'f.txt'), 'utf8')).toBe(seed);
  });

  test.each([
    ['at the cap', 12, 'é-é-', 'ééb', true, 'ééb-ééb-'],
    ['of any size when uncapped', null, 'é'.repeat(512), 'b'.repeat(513), true, 'b'.repeat(512 * 513)],
    ['over the cap for a single match', 4, 'é-', 'bbbb', true, 'bbbb-'],
    ['over the cap without replace_all', 4, 'é-', 'bbbb', false, 'bbbb-'],
  ])('edit writes a result %s', async (_, maxFileBytes, seed, new_string, replace_all, want) => {
    fs.writeFileSync(path.join(dir, 'f.txt'), seed);

    await betaEditTool({ workdir: dir, maxFileBytes }).run({
      file_path: 'f.txt',
      old_string: 'é',
      new_string,
      replace_all,
    });

    expect(fs.readFileSync(path.join(dir, 'f.txt'), 'utf8')).toBe(want);
  });

  test('edit still refuses a directory even when maxFileBytes is null', async () => {
    fs.mkdirSync(path.join(dir, 'sub'));
    await expect(
      betaEditTool({ workdir: dir, maxFileBytes: null }).run({
        file_path: 'sub',
        old_string: 'a',
        new_string: 'b',
      }),
    ).rejects.toThrow(/not a regular file/);
  });

  test('read honours a custom maxFileBytes below the file size', async () => {
    fs.writeFileSync(path.join(dir, 'f.txt'), Buffer.alloc(2000, 'a'));
    const err = await Promise.resolve(
      betaReadTool({ workdir: dir, maxFileBytes: 1024 }).run({ file_path: 'f.txt' }),
    ).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ToolError);
    expect((err as Error).message).toMatch(/exceeds .*limit/);
    expect((err as Error).message).toContain('view_range');
    expect((err as Error).message).not.toContain('bash');
  });

  test('read allows an oversized file when maxFileBytes is null (uncapped)', async () => {
    fs.writeFileSync(path.join(dir, 'big.txt'), Buffer.alloc(257 * 1024, 'a'));
    await expect(
      betaReadTool({ workdir: dir, maxFileBytes: null }).run({ file_path: 'big.txt' }),
    ).resolves.toContain('a');
  });

  test('read still refuses a directory even when maxFileBytes is null', async () => {
    fs.mkdirSync(path.join(dir, 'sub'));
    await expect(
      betaReadTool({ workdir: dir, maxFileBytes: null }).run({ file_path: 'sub' }),
    ).rejects.toThrow(/not a regular file/);
  });

  test.each([
    { tool: betaReadTool, input: { file_path: '../x' } },
    { tool: betaWriteTool, input: { file_path: '../x', content: '' } },
    { tool: betaEditTool, input: { file_path: '../x', old_string: 'a', new_string: 'b' } },
    { tool: betaGlobTool, input: { pattern: '*', path: '../x' } },
    { tool: betaGrepTool, input: { pattern: 'a', path: '../x' } },
  ])('$tool.name names itself when it refuses a path', async ({ tool, input }) => {
    const { name, run } = tool(env);
    await expect(run(input)).rejects.toThrow(
      new ToolError(`${name}: path "../x" is outside the session's working directory`),
    );
  });

  test('write outside workdir via dot-dot is rejected by the path jail', async () => {
    await expect(betaWriteTool(env).run({ file_path: '../escape.txt', content: 'x' })).rejects.toThrow(
      /is outside the session's working directory/,
    );
  });

  test('file tools confinement matrix: workdir + allowedRoots reachable, readOnlyRoots refuse writes, everything else rejected', async () => {
    const work = path.join(dir, 'work');
    const notes = path.join(dir, 'mnt', 'notes');
    const facts = path.join(dir, 'mnt', 'facts');
    const outside = path.join(dir, 'outside');
    for (const d of [work, notes, facts, outside]) fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(facts, 'facts.md'), 'immutable');
    fs.writeFileSync(path.join(outside, 'secret.txt'), 'secret');
    const ctx: AgentToolContext = { workdir: work, allowedRoots: [notes, facts], readOnlyRoots: [facts] };
    const OUTSIDE_ALL = /outside the session's working directory and its other permitted directories/;

    await betaWriteTool(ctx).run({ file_path: 'w.txt', content: 'in workdir' });
    expect(fs.readFileSync(path.join(work, 'w.txt'), 'utf8')).toBe('in workdir');

    const note = path.join(notes, 'note.md');
    await betaWriteTool(ctx).run({ file_path: note, content: 'remembered fact' });
    expect(await betaReadTool(ctx).run({ file_path: note })).toBe('remembered fact');
    await betaEditTool(ctx).run({ file_path: note, old_string: 'fact', new_string: 'thing' });
    expect(fs.readFileSync(note, 'utf8')).toBe('remembered thing');

    const fact = path.join(facts, 'facts.md');
    expect(await betaReadTool(ctx).run({ file_path: fact })).toBe('immutable');
    await expect(betaWriteTool(ctx).run({ file_path: fact, content: 'x' })).rejects.toThrow(/read-only/);
    await expect(
      betaEditTool(ctx).run({ file_path: fact, old_string: 'immutable', new_string: 'x' }),
    ).rejects.toThrow(/read-only/);
    expect(fs.readFileSync(fact, 'utf8')).toBe('immutable');

    await expect(betaReadTool(ctx).run({ file_path: path.join(outside, 'secret.txt') })).rejects.toThrow(
      OUTSIDE_ALL,
    );
    await expect(
      betaWriteTool(ctx).run({ file_path: path.join(outside, 'new.txt'), content: 'x' }),
    ).rejects.toThrow(OUTSIDE_ALL);
    expect(fs.existsSync(path.join(outside, 'new.txt'))).toBe(false);
  });

  testPosix('a symlinked read-only root that is also an allowed root still refuses writes', async () => {
    const work = path.join(dir, 'work');
    const realStore = path.join(dir, 'real-store');
    const linkStore = path.join(dir, 'link-store');
    fs.mkdirSync(work);
    fs.mkdirSync(realStore);
    fs.symlinkSync(realStore, linkStore, 'dir');
    const leaf: AgentToolContext = { workdir: work, allowedRoots: [linkStore], readOnlyRoots: [linkStore] };
    await expect(resolvePath(leaf, path.join(linkStore, 'note.md'))).resolves.toBe(
      path.join(fs.realpathSync(realStore), 'note.md'),
    );
    await expect(
      betaWriteTool(leaf).run({ file_path: path.join(linkStore, 'note.md'), content: 'x' }),
    ).rejects.toThrow(/read-only/);

    // Same through a symlinked ancestor, for a store that exists and one not yet created.
    const real = path.join(dir, 'real');
    const via = path.join(dir, 'via');
    fs.mkdirSync(path.join(real, 'store'), { recursive: true });
    fs.symlinkSync(real, via, 'dir');
    for (const store of [path.join(via, 'store'), path.join(via, 'newstore')]) {
      const ancestor: AgentToolContext = { workdir: work, allowedRoots: [store], readOnlyRoots: [store] };
      await expect(
        betaWriteTool(ancestor).run({ file_path: path.join(store, 'note.md'), content: 'x' }),
      ).rejects.toThrow(/read-only/);
    }
    expect(fs.existsSync(path.join(real, 'store', 'note.md'))).toBe(false);
    expect(fs.existsSync(path.join(real, 'newstore'))).toBe(false);
  });

  testPosix('no write succeeds while a read-only root cannot be looked up', async () => {
    const root = path.join(dir, 'link');
    fs.mkdirSync(path.join(dir, 'root'));
    fs.symlinkSync('root', root);
    denyLookup(fs.realpathSync(root));
    const write = betaWriteTool({ workdir: dir, readOnlyRoots: [root] });
    await expect(write.run({ file_path: 'a.txt', content: 'x' })).rejects.toThrow(
      `write: cannot check ${root}: permission denied`,
    );
    expect(fs.existsSync(path.join(dir, 'a.txt'))).toBe(false);
  });

  testPosix('a symlink inside the workdir into a read-only root is refused for writes', async () => {
    const work = path.join(dir, 'work');
    const ro = path.join(dir, 'ro');
    fs.mkdirSync(work);
    fs.mkdirSync(ro);
    fs.writeFileSync(path.join(ro, 'f'), 'immutable');
    fs.symlinkSync(path.join(ro, 'f'), path.join(work, 'ln'));
    const ctx: AgentToolContext = { workdir: work, allowedRoots: [ro], readOnlyRoots: [ro] };
    await expect(betaWriteTool(ctx).run({ file_path: 'ln', content: 'x' })).rejects.toThrow(/read-only/);
    expect(fs.readFileSync(path.join(ro, 'f'), 'utf8')).toBe('immutable');
  });

  // Files and directories the tools create must be owner-only regardless of
  // umask, so other local users can't read what an agent wrote; a file that
  // already exists keeps whatever mode its owner gave it.
  const mode = (...segments: string[]) => fs.statSync(path.join(dir, ...segments)).mode & 0o777;

  testPosix('write creates new files and their missing parent directories owner-only', async () => {
    await betaWriteTool(env).run({ file_path: 'a/b/new.txt', content: 'secret' });
    expect(mode('a', 'b', 'new.txt') & 0o077).toBe(0);
    expect(mode('a', 'b') & 0o077).toBe(0);
    expect(mode('a') & 0o077).toBe(0);
  });

  testPosix('edit keeps the existing mode so an executable script stays executable', async () => {
    fs.writeFileSync(path.join(dir, 'run.sh'), '#!/bin/sh\necho old\n');
    fs.chmodSync(path.join(dir, 'run.sh'), 0o755);
    await betaEditTool(env).run({ file_path: 'run.sh', old_string: 'old', new_string: 'new' });
    expect(mode('run.sh')).toBe(0o755);
  });

  testPosix('write over an existing file keeps its mode instead of resetting it', async () => {
    fs.writeFileSync(path.join(dir, 'shared.txt'), 'v1');
    fs.chmodSync(path.join(dir, 'shared.txt'), 0o640);
    await betaWriteTool(env).run({ file_path: 'shared.txt', content: 'v2' });
    expect(mode('shared.txt')).toBe(0o640);
    expect(fs.readFileSync(path.join(dir, 'shared.txt'), 'utf8')).toBe('v2');
  });
});

describe('fs tools (read of images, PDFs and other binary files)', () => {
  let dir: string;
  let env: AgentToolContext;

  const JPEG_BYTES = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32)]);
  const PNG_BYTES = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.alloc(32),
  ]);
  const PDF_BYTES = Buffer.concat([Buffer.from('%PDF-1.4\n%'), Buffer.from([0xe2, 0xe3, 0xcf, 0xd3, 0x0a])]);

  beforeEach(() => {
    dir = tmpdir();
    env = { workdir: dir };
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  test.each([
    ['slide.jpg', JPEG_BYTES, 'image', 'image/jpeg'],
    ['slide.JPEG', JPEG_BYTES, 'image', 'image/jpeg'],
    ['chart.png', PNG_BYTES, 'image', 'image/png'],
    ['loop.gif', Buffer.concat([Buffer.from('GIF89a'), Buffer.from([0xff, 0xfe])]), 'image', 'image/gif'],
    [
      'photo.webp',
      Buffer.concat([Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 '), Buffer.from([0xff, 0xfe])]),
      'image',
      'image/webp',
    ],
    ['doc.pdf', PDF_BYTES, 'document', 'application/pdf'],
  ])('read returns %s as a base64 content block', async (name, bytes, type, mediaType) => {
    fs.writeFileSync(path.join(dir, name), bytes);

    const out = await betaReadTool(env).run({ file_path: name });

    expect(out).toEqual([
      { type, source: { type: 'base64', media_type: mediaType, data: bytes.toString('base64') } },
    ]);
  });

  test.each([
    ['big.png', PNG_BYTES, Math.floor((5 * 1024 * 1024) / 4) * 3],
    ['big.pdf', PDF_BYTES, 20 * 1024 * 1024],
  ])('read returns %s at its default cap and refuses it one byte over', async (name, head, cap) => {
    fs.writeFileSync(path.join(dir, name), head);
    fs.truncateSync(path.join(dir, name), cap);
    expect(await betaReadTool(env).run({ file_path: name })).toHaveLength(1);

    fs.truncateSync(path.join(dir, name), cap + 1);
    const err = await Promise.resolve(betaReadTool(env).run({ file_path: name })).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ToolError);
    expect((err as Error).message).toBe(
      `read: ${name} is ${cap + 1} bytes, exceeds ${cap}-byte limit for image/PDF files.`,
    );
  });

  test.each([
    ['img.png', { maxImageBase64Bytes: 1024 }, { maxImageBase64Bytes: 4096 }, PNG_BYTES],
    ['img.png', { maxFileBytes: 1024 }, { maxFileBytes: 4096 }, PNG_BYTES],
    ['doc.pdf', { maxPdfBytes: 1024 }, { maxPdfBytes: 4096 }, PDF_BYTES],
    ['doc.pdf', { maxFileBytes: 1024 }, { maxFileBytes: 4096 }, PDF_BYTES],
  ])('read of a 2 KiB %s is refused with %j and allowed with %j', async (name, tight, loose, head) => {
    fs.writeFileSync(path.join(dir, name), Buffer.concat([head, Buffer.alloc(2048)]));

    await expect(betaReadTool({ workdir: dir, ...tight }).run({ file_path: name })).rejects.toThrow(
      /exceeds .*limit/,
    );
    expect(await betaReadTool({ workdir: dir, ...loose }).run({ file_path: name })).toHaveLength(1);
  });

  test.each([
    ['big.png', { maxImageBase64Bytes: null }, PNG_BYTES, 5 * 1024 * 1024],
    ['big.pdf', { maxPdfBytes: null }, PDF_BYTES, 20 * 1024 * 1024 + 1],
  ])('read returns %s over its default cap with %j', async (name, uncapped, head, size) => {
    fs.writeFileSync(path.join(dir, name), head);
    fs.truncateSync(path.join(dir, name), size);

    const out = await betaReadTool({ workdir: dir, ...uncapped }).run({ file_path: name });

    expect(out).toHaveLength(1);
  });

  test('read returns an image with the media type of its content, not of its name', async () => {
    fs.writeFileSync(path.join(dir, 'photo.png'), JPEG_BYTES);

    const out = await betaReadTool(env).run({ file_path: 'photo.png' });

    expect(out).toEqual([
      {
        type: 'image',
        source: { type: 'base64', media_type: 'image/jpeg', data: JPEG_BYTES.toString('base64') },
      },
    ]);
  });

  testPosix.each([
    ['photo.png', 'blob'],
    ['latest', 'photo.png'],
  ])('read returns an image through the symlink %s to %s', async (link, target) => {
    fs.writeFileSync(path.join(dir, target), PNG_BYTES);
    fs.symlinkSync(target, path.join(dir, link));

    const out = await betaReadTool(env).run({ file_path: link });

    expect(out).toEqual([
      {
        type: 'image',
        source: { type: 'base64', media_type: 'image/png', data: PNG_BYTES.toString('base64') },
      },
    ]);
  });

  test.each([
    ['a Git LFS pointer', 'version https://git-lfs.github.com/spec/v1\n'],
    ['an empty file', ''],
    ['a text shorter than a WebP header', 'RIFFWEBP'],
  ])('read returns %s named .png as text', async (_what, text) => {
    fs.writeFileSync(path.join(dir, 'chart.png'), text);

    const out = await betaReadTool(env).run({ file_path: 'chart.png' });

    expect(out).toBe(text);
  });

  test('read refuses view_range on an image', async () => {
    fs.writeFileSync(path.join(dir, 'slide.jpg'), JPEG_BYTES);

    await expect(betaReadTool(env).run({ file_path: 'slide.jpg', view_range: [1, 2] })).rejects.toThrow(
      'read: view_range is not supported for image/PDF files',
    );
  });

  test.each([
    ['a binary file', 'f.bin', Buffer.from([0xff, 0xfe, 0x00, 0x01]), undefined],
    ['a binary file named .pdf that is not a PDF', 'f.pdf', Buffer.from([0xff, 0xfe, 0x00, 0x01]), undefined],
    ['a Latin-1 file', 'f.txt', Buffer.from('caf\xe9\n', 'latin1'), undefined],
    ['a range of a Latin-1 file', 'f.txt', Buffer.from('one\ncaf\xe9\n', 'latin1'), [1, 1]],
    [
      'a range of a Latin-1 file over the size cap',
      'f.txt',
      Buffer.from('\xe9\n'.repeat(60_000), 'latin1'),
      [1, 2],
    ],
  ])('read refuses %s', async (_what, name, bytes, view_range) => {
    fs.writeFileSync(path.join(dir, name), bytes);

    const err = await Promise.resolve(betaReadTool(env).run({ file_path: name, view_range })).catch(
      (e: unknown) => e,
    );

    expect(err).toBeInstanceOf(ToolError);
    expect((err as Error).message).toBe(
      `read: ${name}: not valid UTF-8 text (binary files are only supported for image/PDF extensions)`,
    );
  });
});

describe('search tools (glob/grep)', () => {
  let dir: string;
  let env: AgentToolContext;

  beforeEach(() => {
    dir = tmpdir();
    env = { workdir: dir };
    fs.mkdirSync(path.join(dir, 'sub'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'a.txt'), 'alpha\nbeta\n');
    fs.writeFileSync(path.join(dir, 'sub', 'b.ts'), 'gamma\n');
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  test('glob with **/*.ts finds nested TypeScript files', async () => {
    const out = await betaGlobTool(env).run({ pattern: '**/*.ts' });
    expect(out).toContain(path.join(dir, 'sub', 'b.ts'));
    expect(out).not.toContain('a.txt');
  });

  test('glob returns the literal "no matches" string when nothing matches', async () => {
    const out = await betaGlobTool(env).run({ pattern: '**/*.nomatch' });
    expect(out).toBe('no matches');
  });

  test('glob with a path argument searches only under that subdirectory', async () => {
    const out = await betaGlobTool(env).run({ pattern: '*.ts', path: 'sub' });
    expect(out).toContain(path.join(dir, 'sub', 'b.ts'));
    expect(out).not.toContain('a.txt');
  });

  test('glob rejects an absolute pattern', async () => {
    await expect(betaGlobTool(env).run({ pattern: path.join(dir, '*.txt') })).rejects.toThrow(
      /absolute pattern not permitted/,
    );
  });

  test('glob rejects a ".." pattern that would walk fs.glob out of the workdir, literal or brace-expanded', async () => {
    for (const pattern of ['../*', '../../**/*.ts', '{..,x}/*', '{a,../outside}/*']) {
      await expect(betaGlobTool(env).run({ pattern })).rejects.toThrow(/not permitted in the pattern/);
    }
  });

  testPosix(
    'glob never returns entries outside the search root for patterns that spell ".." indirectly',
    async () => {
      const outside = tmpdir();
      try {
        fs.writeFileSync(path.join(outside, 'secret.txt'), 'leaked\n');
        expect(await betaGlobTool(env).run({ pattern: '[.][.]/*/secret.txt' })).toBe('no matches');
        expect(await betaGlobTool(env).run({ pattern: `[.][.]/${path.basename(outside)}/*` })).toBe(
          'no matches',
        );
      } finally {
        fs.rmSync(outside, { recursive: true, force: true });
      }
    },
  );

  test('glob and grep reach an allowed root', async () => {
    const mnt = tmpdir();
    try {
      const notes = path.join(mnt, 'notes');
      fs.mkdirSync(notes);
      fs.writeFileSync(path.join(notes, 'note.md'), 'remembered fact\n');
      const ctx: AgentToolContext = { workdir: dir, allowedRoots: [notes] };
      expect(await betaGlobTool(ctx).run({ pattern: '*.md', path: notes })).toContain('note.md');
      expect(await betaGrepTool(ctx).run({ pattern: 'remembered', path: notes })).toContain('note.md');
    } finally {
      fs.rmSync(mnt, { recursive: true, force: true });
    }
  });

  // A pattern that *names* a symlinked directory makes fs.glob
  // descend through it and report entries with the raw parent path
  // (`workdir/link_out/secret.ts`), which a lexical isWithin check would pass.
  // The post-filter must check the *resolved* path instead. Recursive `**`
  // descent does not follow the link, so the explicit-name form is the bypass.
  testPosix('glob drops matches that resolve outside the workdir via a symlinked directory', async () => {
    const outside = tmpdir();
    try {
      fs.writeFileSync(path.join(outside, 'secret.ts'), 'leaked\n');
      fs.symlinkSync(outside, path.join(dir, 'link_out'), 'dir');
      expect(await betaGlobTool(env).run({ pattern: 'link_out/*.ts' })).toBe('no matches');
      expect(await betaGlobTool(env).run({ pattern: 'link_out/**' })).toBe('no matches');
      // The in-jail tree is unaffected.
      expect(await betaGlobTool(env).run({ pattern: '**/*.ts' })).toContain(path.join(dir, 'sub', 'b.ts'));
    } finally {
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });

  testPosix('glob keeps matches reached via a symlink that stays inside the workdir', async () => {
    fs.symlinkSync(path.join(dir, 'sub'), path.join(dir, 'link_in'), 'dir');
    const out = await betaGlobTool(env).run({ pattern: 'link_in/*.ts' });
    expect(out).toContain('b.ts');
  });

  testPosix('glob still returns matches when the workdir is itself a symlink', async () => {
    const link = path.join(path.dirname(dir), path.basename(dir) + '-link');
    fs.symlinkSync(dir, link, 'dir');
    try {
      const out = await betaGlobTool({ workdir: link }).run({ pattern: '**/*.ts' });
      expect(out).toContain('b.ts');
    } finally {
      fs.rmSync(link, { force: true });
    }
  });

  describePosix('the rg that grep runs', () => {
    let host: string;
    const originalEnv = process.env;
    const originalCwd = process.cwd();

    function writeRg(where: string, script: string): string {
      fs.mkdirSync(path.join(host, where), { recursive: true });
      fs.writeFileSync(path.join(host, where, 'rg'), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
      return path.join(host, where);
    }

    beforeEach(() => {
      host = fs.realpathSync(tmpdir());
      process.env = { ...originalEnv };
      writeRg('cwd/bin', 'echo planted');
      process.chdir(writeRg('cwd', 'echo planted'));
    });
    afterEach(() => {
      process.chdir(originalCwd);
      process.env = originalEnv;
      fs.rmSync(host, { recursive: true, force: true });
    });

    test.each(['.', '', 'bin', '../cwd'])('does not come from the PATH entry %j', async (entry) => {
      process.env['PATH'] = entry;
      expect(await betaGrepTool(env).run({ pattern: 'beta' })).toBe(`${path.join(dir, 'a.txt')}:2:beta`);

      const system = writeRg('system', 'echo "$0"');
      process.env['PATH'] = [entry, system].join(path.delimiter);
      expect(await betaGrepTool(env).run({ pattern: 'beta' })).toBe(`${path.join(system, 'rg')}\n`);
    });

    test('is not a directory called rg', async () => {
      fs.mkdirSync(path.join(host, 'dir', 'rg'), { recursive: true });
      const system = writeRg('system', 'echo "$0"');
      process.env['PATH'] = [path.join(host, 'dir'), system].join(path.delimiter);
      expect(await betaGrepTool(env).run({ pattern: 'beta' })).toBe(`${path.join(system, 'rg')}\n`);
    });

    test.each(['workdir/bin', 'allowed/bin', 'linked-dir', 'linked-file', 'WORKDIR/bin', 'cafe\u0301/bin'])(
      'is not inside a directory the file tools can write (PATH entry %j)',
      async (entry) => {
        const ctx = {
          workdir: path.join(host, 'workdir'),
          allowedRoots: [path.join(host, 'allowed'), path.join(host, 'caf\u00e9')],
        };
        for (const bin of ['allowed/bin', 'WORKDIR/bin', 'cafe\u0301/bin']) writeRg(bin, 'echo planted');
        fs.symlinkSync(writeRg('workdir/bin', 'echo planted'), path.join(host, 'linked-dir'));
        fs.mkdirSync(path.join(host, 'linked-file'));
        fs.symlinkSync(path.join(ctx.workdir, 'bin', 'rg'), path.join(host, 'linked-file', 'rg'));
        fs.writeFileSync(path.join(ctx.workdir, 'a.txt'), 'alpha\nbeta\n');

        process.env['PATH'] = path.join(host, entry);
        expect(await betaGrepTool(ctx).run({ pattern: 'beta' })).toBe(
          `${path.join(ctx.workdir, 'a.txt')}:2:beta`,
        );

        const system = writeRg('system', 'echo "$0"');
        process.env['PATH'] = [path.join(host, entry), system].join(path.delimiter);
        expect(await betaGrepTool(ctx).run({ pattern: 'beta' })).toBe(`${path.join(system, 'rg')}\n`);
      },
    );

    test('is started by its resolved path', async () => {
      const system = writeRg('system', 'echo "$0"');
      fs.symlinkSync(system, path.join(host, 'linked-dir'));
      process.env['PATH'] = path.join(host, 'linked-dir');
      expect(await betaGrepTool(env).run({ pattern: 'beta' })).toBe(`${path.join(system, 'rg')}\n`);
    });

    test('is started under the name rg', async () => {
      fs.mkdirSync(path.join(host, 'system'));
      fs.symlinkSync(process.execPath, path.join(host, 'system', 'rg'));
      process.env['PATH'] = path.join(host, 'system');
      await expect(betaGrepTool(env).run({ pattern: 'beta' })).rejects.toThrow(/^grep: rg failed: rg: /);
    });

    test.skipIf(process.platform !== 'linux')('fails the call when too many files are open', async () => {
      process.env['PATH'] = [writeRg('system', 'echo "$0"'), process.env['PATH']].join(path.delimiter);
      await withNoFilesLeft(async () => {
        await expect(betaGrepTool(env).run({ pattern: 'beta' })).rejects.toThrow(
          /^grep: rg failed: .*EMFILE/,
        );
      });
    });

    test('is not used when a directory the file tools can write cannot be resolved', async () => {
      fs.symlinkSync('loop', path.join(host, 'loop'));
      process.env['PATH'] = writeRg('system', 'echo "$0"');
      const ctx = { ...env, allowedRoots: [path.join(host, 'loop')] };
      expect(await betaGrepTool(ctx).run({ pattern: 'beta' })).toBe(`${path.join(dir, 'a.txt')}:2:beta`);
    });

    test('does not inherit ANTHROPIC_* credential env vars', async () => {
      process.env['PATH'] = writeRg('system', 'echo "[$ANTHROPIC_API_KEY$Anthropic_Fake] [$KEPT]"');
      process.env['ANTHROPIC_API_KEY'] = 'sk-ant-should-not-leak';
      process.env['Anthropic_Fake'] = 'sk-ant-should-not-leak';
      process.env['KEPT'] = 'kept';
      expect(await betaGrepTool(env).run({ pattern: 'beta' })).toBe('[] [kept]\n');
    });
  });

  test('grep finds a line and reports file:lineno:content (works with or without rg on PATH)', async () => {
    const out = await betaGrepTool(env).run({ pattern: 'beta' });
    expect(out).toMatch(/a\.txt:2:beta/);
  });

  test('grep without rg stops reading a file at a NUL byte', async () => {
    const originalEnv = process.env;
    process.env = { ...originalEnv, PATH: '' };
    try {
      fs.writeFileSync(path.join(dir, 'blob'), `${'\0'.repeat(1 << 17)}\nbeta\n`);
      expect(await betaGrepTool(env).run({ pattern: 'beta' })).toBe(`${path.join(dir, 'a.txt')}:2:beta`);
    } finally {
      process.env = originalEnv;
    }
  });

  describePosix('grep with a ripgrep config file on the host', () => {
    let host: string;
    const originalEnv = process.env;

    beforeEach(() => {
      host = tmpdir();
      fs.writeFileSync(path.join(host, 'ripgreprc'), '--follow\n');
      process.env = { ...originalEnv, RIPGREP_CONFIG_PATH: path.join(host, 'ripgreprc') };
    });
    afterEach(() => {
      process.env = originalEnv;
      fs.rmSync(host, { recursive: true, force: true });
    });

    test('does not follow a link out of the workdir (works with or without rg on PATH)', async () => {
      fs.writeFileSync(path.join(host, 'secret.txt'), 'leaked\n');
      fs.symlinkSync(host, path.join(dir, 'link_out'), 'dir');
      expect(await betaGrepTool(env).run({ pattern: 'leaked' })).toBe('no matches');
      expect(await betaGrepTool(env).run({ pattern: 'beta' })).toMatch(/a\.txt:2:beta/);
    });

    test('passes --no-config to rg', async () => {
      fs.writeFileSync(path.join(host, 'rg'), '#!/bin/sh\nprintf "%s\\n" "$1"\n', { mode: 0o755 });
      process.env['PATH'] = host;
      expect(await betaGrepTool(env).run({ pattern: 'beta' })).toBe('--no-config\n');
    });
  });
});

describe('grep without ripgrep', () => {
  // Backtracks for tens of seconds, not forever, so that a regression fails these tests instead of hanging them.
  const SLOW_PATTERN = '^(a+)+$';
  const SLOW_LINE = `${'a'.repeat(30)}b`;
  const TIMEOUT_MS = 60_000;
  const READY = `const { parentPort } = require('node:worker_threads'); parentPort.postMessage([]);`;
  const ABORTED = new ToolError('grep: aborted');
  const TIMED_OUT = new ToolError('grep: timed out after 60s');
  const realSetTimeout = setTimeout;

  let dir: string;
  let controller = new AbortController();

  const write = (rel: string, content: string): string => {
    const file = path.join(dir, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
    return file;
  };

  const grep = async (pattern: string, file?: string): Promise<unknown> => {
    const toolUse = { type: 'tool_use', id: 'toolu_test', name: 'grep', input: {} } as const;
    const { signal } = controller;
    return betaGrepTool({ workdir: dir }).run(
      { pattern, path: file },
      { toolUse, toolUseBlock: toolUse, signal },
    );
  };

  /** Polls in real time, because `vi.waitFor` would advance the fake clock. */
  const until = async (condition: () => boolean): Promise<void> => {
    while (!condition()) await new Promise((resolve) => realSetTimeout(resolve, 10));
  };

  /** Waits until the worker has burned CPU that this idle thread has not. */
  const untilBusy = async (): Promise<void> => {
    await until(() => workers.spawned.length === 1);
    const before = process.cpuUsage();
    await until(() => process.cpuUsage(before).user > 300_000);
  };

  const refuse = (): never => {
    throw new Error('refused');
  };

  beforeEach(() => {
    dir = tmpdir();
    // A failed test's searches would hold up the next test's.
    controller.abort();
    controller = new AbortController();
    workers.spawned = [];
    workers.messages = 0;
    vi.stubEnv('PATH', dir);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  afterEach(async () => {
    const timers = vi.getTimerCount();
    workers.onSpawn = undefined;
    vi.useRealTimers();
    vi.unstubAllEnvs();
    fs.rmSync(dir, { recursive: true, force: true });

    // However a search ends, it leaves no timer, listener or thread behind.
    expect(timers).toBe(0);
    expect(getEventListeners(controller.signal, 'abort')).toEqual([]);
    await until(() => workers.spawned.every(({ threadId }) => threadId === -1));
  });

  test('a backtracking regex times out, with the event loop free until then', async () => {
    write('a.txt', SLOW_LINE);
    const failure = expect(grep(SLOW_PATTERN)).rejects.toThrow(TIMED_OUT);
    await untilBusy();
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS - 1);
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    await failure;
  });

  test('a timeout returns the matches found before it', async () => {
    const file = write('a.txt', `aaa\n${'-\n'.repeat(1000)}${SLOW_LINE}`);
    const search = grep(SLOW_PATTERN);
    await until(() => workers.messages === 2);
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS);
    expect(await search).toBe(`${file}:1:aaa\n[the search was cut short after 60000 ms]`);
  });

  test.each([
    ['a backtracking regex', undefined],
    ['a worker that never gets ready', () => `for (const end = Date.now() + 30_000; Date.now() < end; );`],
  ])('an abort stops %s', async (_name, onSpawn) => {
    write('a.txt', SLOW_LINE);
    workers.onSpawn = onSpawn;
    const failure = expect(grep(SLOW_PATTERN)).rejects.toThrow(ABORTED);
    await untilBusy();
    controller.abort();
    await failure;
  });

  test('four searches run at a time, first come first served, each with its own 60 seconds', async () => {
    write('a.txt', SLOW_LINE);
    const ended: number[] = [];
    const searches: Promise<unknown>[] = [];
    for (let i = 0; i < 9; i++) {
      const failure = expect(grep(SLOW_PATTERN)).rejects.toThrow(TIMED_OUT);
      searches.push(failure.then(() => ended.push(i)));
      await until(() => getEventListeners(controller.signal, 'abort').length === i + 1);
    }
    for (const [running, started] of [
      [4, 4],
      [4, 8],
      [1, 9],
    ] as const) {
      await until(() => workers.spawned.length >= started);
      expect(vi.getTimerCount()).toBe(running);
      await vi.advanceTimersByTimeAsync(TIMEOUT_MS);
    }
    await Promise.all(searches);
    expect(ended).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  test('an abort ends a search that waits, which takes no place', async () => {
    write('a.txt', SLOW_LINE);
    for (const started of [4, 8]) {
      const running = (controller = new AbortController());
      const aborted = Array.from({ length: 4 }, () => expect(grep(SLOW_PATTERN)).rejects.toThrow(ABORTED));
      await until(() => workers.spawned.length === started);

      controller = new AbortController();
      const failure = expect(grep(SLOW_PATTERN)).rejects.toThrow(ABORTED);
      await until(() => getEventListeners(controller.signal, 'abort').length === 1);
      expect(vi.getTimerCount()).toBe(4);
      controller.abort();
      await failure;

      running.abort();
      await Promise.all(aborted);
    }
  });

  test.each([
    ['matches', undefined],
    ['is refused a worker', refuse],
    ['fails', () => `${READY}parentPort.on('message', () => process.exit(3));`],
  ])('a search that %s makes room for the next one', async (_name, onSpawn) => {
    for (let i = 0; i < 20; i++) write(`${i}.txt`, 'beta\n');
    let started = 0;
    let ended = 0;
    let most = 0;
    workers.onSpawn = (source) => {
      most = Math.max(most, ++started - ended);
      return onSpawn?.() ?? String(source);
    };
    const searches = Array.from({ length: 6 }, () => grep('beta').finally(() => ended++));
    await Promise.allSettled(searches);
    expect(started).toBe(6);
    expect(most).toBeLessThanOrEqual(4);
  });

  test('starts no worker for an aborted signal, an invalid regex, or a tree with no lines', async () => {
    write('empty.txt', '');
    expect(await grep('a')).toBe('no matches');
    await expect(grep('(')).rejects.toThrow(
      new ToolError('grep: invalid regex: Invalid regular expression: /(/: Unterminated group'),
    );
    controller.abort();
    await expect(grep('a')).rejects.toThrow(ABORTED);
    expect(workers.spawned).toEqual([]);
  });

  test('the worker gets no environment, no preloads, and as much stack as the main thread', async () => {
    write('a.txt', 'beta\n');
    await grep('beta');
    expect(workers.options).toMatchObject({ env: {}, execArgv: [], resourceLimits: { stackSizeMb: 8 } });
  });

  describe.each([
    ['on a worker', undefined],
    ['where a worker is refused', refuse],
    ['where the worker errors before it is ready', () => `throw new Error('refused');`],
    ['where the worker exits before it is ready', () => `process.exit(0);`],
  ])('%s', (_name, onSpawn) => {
    beforeEach(() => void (workers.onSpawn = onSpawn));

    test('numbers the lines of a file that spans batches', async () => {
      const lines = Array.from({ length: 3000 }, (_, i) => (i % 999 === 0 ? `needle ${i}` : `line ${i}`));
      lines[3] = 'needle '.repeat(300);
      const file = write('sub/a.txt', lines.join('\r\n'));
      expect(await grep('^needle')).toBe(
        [0, 999, 1998, 2997].map((i) => `${file}:${i + 1}:needle ${i}`).join('\n'),
      );
    });

    test('stops at the output limit', async () => {
      for (const name of ['a.txt', 'b.txt']) write(name, `${'beta '.repeat(100)}\n`.repeat(1000));
      const lines = String(await grep('beta')).split('\n');
      expect(lines.indexOf('[output truncated at 102400 bytes]')).toBe(lines.length - 1);
      expect(lines.length).toBeLessThan(1000);
    });

    test('skips the rest of a file once the regex overflows on one of its lines', async () => {
      const file = write('a.txt', `b\n${'b'.repeat(1990)}\n${'b\n'.repeat(2000)}`);
      expect(await grep('^(?:(?:a?){2000}b)*c?$')).toBe(`${file}:1:b`);
    });
  });

  test('a search that ends while its worker starts does not move to this thread', async () => {
    write('a.txt', SLOW_LINE);
    workers.onSpawn = () => {
      vi.advanceTimersByTime(TIMEOUT_MS);
      return refuse();
    };
    await expect(grep(SLOW_PATTERN)).rejects.toThrow(TIMED_OUT);
  });

  // A file that can't be opened, so that its late error is seen to be handled.
  testPosix('a search aborted before its first line starts no worker afterwards', async () => {
    fs.chmodSync(write('unreadable.txt', 'beta\n'), 0);
    for (const file of ['unreadable.txt', write('a.txt', 'beta\n')]) {
      controller = new AbortController();
      const failure = expect(grep('beta', file)).rejects.toThrow(ABORTED);
      while (getEventListeners(controller.signal, 'abort').length === 0) {
        await new Promise((resolve) => setImmediate(resolve));
      }
      controller.abort();
      await failure;
    }

    controller = new AbortController();
    expect(await grep('beta')).toContain('a.txt:1:beta');
    expect(workers.spawned).toHaveLength(1);
  });

  test('a pattern that only the worker rejects fails the search, and does not move it to this thread', async () => {
    write('a.txt', 'beta\n');
    workers.onSpawn = (source) => `RegExp = function () { throw new Error('too deep'); };${source}`;
    await expect(grep('beta')).rejects.toThrow(
      expect.objectContaining({ content: 'grep: search failed: too deep' }),
    );
  });

  test.each([
    [`parentPort.on('message', () => { throw new Error('gone'); });`, 'gone'],
    [`parentPort.on('message', () => process.exit(3));`, 'worker exited with code 3'],
    [`parentPort.once('message', () => parentPort.postMessage([false]));`, 'worker exited with code 0'],
  ])('a worker that fails once ready fails the search: %s', async (source, message) => {
    write('a.txt', 'beta\n');
    write('b.txt', 'beta\n');
    workers.onSpawn = () => READY + source;
    await expect(grep('beta')).rejects.toThrow(
      expect.objectContaining({ content: `grep: search failed: ${message}`, cause: expect.any(Error) }),
    );
  });
});

const describeBash = process.platform === 'win32' ? describe.skip : describe;

describe('betaBashTool options', () => {
  test.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects invalid maxBashTimeoutMs %s with RangeError',
    (maxBashTimeoutMs) => {
      expect(() => betaBashTool({ workdir: tmpdir(), maxBashTimeoutMs })).toThrow(RangeError);
    },
  );
});

describeBash('betaBashTool', () => {
  let dir: string;
  let tool: BetaRunnableTool<{ command?: string; restart?: boolean; timeout_ms?: number }>;

  beforeEach(() => {
    dir = tmpdir();
    tool = betaBashTool({ workdir: dir });
  });
  afterEach(async () => {
    await tool.close?.();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test('exporting a variable in one call makes it readable in a later call (state persists across the closure-held session)', async () => {
    expect(await tool.run({ command: 'export FOO=bar; echo set' })).toBe('set');
    expect(await tool.run({ command: 'echo $FOO' })).toBe('bar');
  });

  test('restart drops state so a previously exported variable is no longer set', async () => {
    await tool.run({ command: 'export FOO=bar' });
    expect(await tool.run({ command: 'echo $FOO', restart: true })).toBe('');
  });

  const failure = async (result: unknown): Promise<unknown> => {
    const err = await Promise.resolve(result).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ToolError);
    return (err as ToolError).content;
  };
  const resultOf = (result: unknown) =>
    Promise.resolve(result).then(
      (output) => [output, false],
      (e: ToolError) => [e.content, true],
    );
  const isRunning = (pid: unknown): boolean => {
    const state = spawnSync('ps', ['-o', 'stat=', '-p', String(pid)], { encoding: 'utf8' }).stdout.trim();
    return state !== '' && !state.startsWith('Z');
  };
  const STATE = 'echo $$ $PWD $FOO';
  const HOW_TO_RESTART =
    'Call bash with restart set to true to start a new one. It starts in the original working directory, ' +
    "without the old shell's variables, activated environments and background jobs.";
  const SHELL_GONE = `[The shell is gone. ${HOW_TO_RESTART}]`;
  const COMMAND_NOT_RUN = `[This command did not run, because the shell is gone. ${HOW_TO_RESTART}]`;
  const withSignal = (signal: AbortSignal) => {
    const toolUse = { type: 'tool_use', id: 'toolu_1', name: 'bash', input: {} } as const;
    return { toolUse, toolUseBlock: toolUse, signal };
  };
  const abort = async (command: string) =>
    expect(await failure(tool.run({ command }, withSignal(AbortSignal.timeout(300))))).toMatch(/^bash: /);

  test.each([
    'sleep 30; touch after',
    'while :; do :; done; touch after',
    'sleep 30 | cat; touch after',
    'x=$(sleep 30); touch after',
    'f() { sleep 30; touch after; }; g() { f; touch after; }; g || touch after',
    'set -e; sleep 30; touch after',
    "(trap '' INT; sleep 30; touch after)",
    'exec sleep 30',
  ])('a timeout kills `%s` and its shell, and keeps its output', async (command) => {
    const job = await tool.run({ command: 'mkdir sub; cd sub; export FOO=bar; sleep 30 & echo $!' });

    expect(
      await failure(tool.run({ command: `echo before; echo err >&2; ${command}`, timeout_ms: 300 })),
    ).toBe(`err\n\ncommand timed out after 0.3s\n\nbefore\n${SHELL_GONE}`);

    await expect.poll(() => isRunning(job)).toBe(false);
    expect(await tool.run({ command: 'echo "$PWD[$FOO]"', restart: true })).toBe(`${fs.realpathSync(dir)}[]`);
    expect(fs.readdirSync(path.join(dir, 'sub'))).toEqual([]);
  });

  test.each([
    ['echo out', ['out\nnote', false]],
    ['exit 1', [`(no output)\n${SHELL_GONE}\nnote`, true]],
  ])('the result of `%s` ends with the note on memory files', async (command, result) => {
    const bash = betaBashTool({ workdir: dir, _saveMemoryFiles: async () => 'note' });

    expect(await resultOf(bash.run({ command }))).toEqual(result);
    await bash.close?.();
  });

  test('an abort kills the command', async () => {
    await abort("sh -c 'echo $$ > child; exec sleep 30'; echo stale");

    await expect.poll(() => isRunning(fs.readFileSync(path.join(dir, 'child'), 'utf8').trim())).toBe(false);
  });

  test('a job that survives the kill can still print', async () => {
    const command = 'set -m; : >"made_$(sleep 1; echo log >&2; echo all)" & wait';

    await failure(tool.run({ command, timeout_ms: 300 }));
    await tool.close?.();

    await expect.poll(() => fs.readdirSync(dir), { timeout: 3_000 }).toEqual(['made_all']);
  });

  describe.each<[string, () => Promise<unknown>]>([
    ['a timeout', () => failure(tool.run({ command: 'sleep 30', timeout_ms: 300 }))],
    ['an abort', () => abort('sleep 30')],
    ['an exit', async () => tool.run({ command: 'exit 0' })],
    [
      'a kill between calls',
      async () => {
        process.kill(Number(await tool.run({ command: 'echo $$' })), 'SIGKILL');
        await new Promise((resolve) => setTimeout(resolve, 200));
      },
    ],
  ])('after %s', (_name, end) => {
    test.each([
      [{ command: 'echo out', restart: true }, 'out'],
      [{ restart: true }, 'bash session restarted'],
    ])('every command is refused until %j', async (restart, output) => {
      await tool.run({ command: 'export FOO=bar' });
      await end();

      expect(await failure(tool.run({ command: 'touch ran' }))).toBe(COMMAND_NOT_RUN);
      expect(await failure(tool.run({}))).toBe('bash: command is required');
      expect(await failure(tool.run({ command: 'touch ran' }))).toBe(COMMAND_NOT_RUN);
      expect(await tool.run(restart)).toBe(output);
      expect(await tool.run({ command: 'echo "[$FOO]"; ls' })).toBe('[]');
    });
  });

  describe.each([
    ['a timeout', (command: string) => failure(tool.run({ command, timeout_ms: 300 }))],
    ['an abort', abort],
  ])('after %s', (_name, stop) => {
    test.each([
      'rm -rf "data/$(sleep 30)"',
      ': > "data/file$(sleep 30)"',
      `(bash -c 'trap "exit 1" INT; while :; do sleep 0.01; done'; rm data/file)`,
      'trap : INT; sleep 30; rm data/file',
    ])('nothing more of `%s` runs', async (command) => {
      fs.mkdirSync(path.join(dir, 'data'));
      fs.writeFileSync(path.join(dir, 'data', 'file'), 'kept');

      await stop(command);
      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(fs.readFileSync(path.join(dir, 'data', 'file'), 'utf8')).toBe('kept');
    });
  });

  test.each([
    ['already aborted', 'true', () => AbortSignal.abort(), false],
    ['waiting its turn', 'sleep 0.5', () => AbortSignal.timeout(100), false],
    ['waiting to restart', 'sleep 0.5', () => AbortSignal.timeout(100), true],
  ])('an abort before the command is sent keeps the shell: %s', async (_name, running, signal, restart) => {
    const state = await tool.run({ command: `export FOO=bar; ${STATE}` });

    const earlier = tool.run({ command: running });
    expect(await failure(tool.run({ command: 'touch ran', restart }, withSignal(signal())))).toMatch(
      /^bash: /,
    );
    await earlier;

    expect(await tool.run({ command: `${STATE}; ls` })).toBe(state);
  });

  test('a command that ended before its timeout was noticed keeps the shell', async () => {
    const state = await tool.run({ command: STATE });

    const result = tool.run({ command: 'echo out', timeout_ms: 100 });
    await new Promise((resolve) => setImmediate(resolve));
    spawnSync('sleep', ['0.5']);

    expect(await result).toBe('out');
    expect(await tool.run({ command: STATE })).toBe(state);
  });

  test.each([
    { timeout_ms: undefined, after: 295_000 },
    { timeout_ms: 0, after: 295_000 },
    { timeout_ms: -5, after: 295_000 },
    { timeout_ms: 600_000, after: 295_000 },
    { timeout_ms: 200_000, after: 200_000 },
  ])('timeout_ms $timeout_ms times out after $after ms', async ({ timeout_ms, after }) => {
    const realSetTimeout = setTimeout;
    const spy = vi
      .spyOn(globalThis, 'setTimeout')
      .mockImplementation(((fn: () => void, ms: number) =>
        realSetTimeout(fn, ms === after ? 200 : ms)) as typeof setTimeout);
    try {
      expect(
        await failure(tool.run({ command: 'sleep 30', ...(timeout_ms === undefined ? {} : { timeout_ms }) })),
      ).toBe(`\ncommand timed out after ${after / 1000}s\n${SHELL_GONE}`);
    } finally {
      spy.mockRestore();
    }
  });

  test.each([
    { maxBashTimeoutMs: 600_000, timeout_ms: 500_000, after: 500_000 },
    { maxBashTimeoutMs: 600_000, timeout_ms: 700_000, after: 600_000 },
    { maxBashTimeoutMs: 600_000, timeout_ms: undefined, after: 295_000 },
    { maxBashTimeoutMs: 1_000, timeout_ms: undefined, after: 1_000 },
    { maxBashTimeoutMs: null, timeout_ms: 3_100_000, after: 3_100_000 },
    { maxBashTimeoutMs: null, timeout_ms: undefined, after: 295_000 },
  ])(
    'maxBashTimeoutMs $maxBashTimeoutMs with timeout_ms $timeout_ms times out after $after ms',
    async ({ maxBashTimeoutMs, timeout_ms, after }) => {
      const configured = betaBashTool({ workdir: dir, maxBashTimeoutMs });
      const realSetTimeout = setTimeout;
      const spy = vi
        .spyOn(globalThis, 'setTimeout')
        .mockImplementation(((fn: () => void, ms: number) =>
          realSetTimeout(fn, ms === after ? 200 : ms)) as typeof setTimeout);
      try {
        expect(
          await failure(
            configured.run({ command: 'sleep 30', ...(timeout_ms === undefined ? {} : { timeout_ms }) }),
          ),
        ).toBe(`\ncommand timed out after ${after / 1000}s\n${SHELL_GONE}`);
      } finally {
        spy.mockRestore();
        await configured.close?.();
      }
    },
  );

  test.each([
    ['echo out; echo err >&2; echo out', 'out\nout\n\nerr', false, true],
    ['echo out; echo err >&2; echo out; (exit 7)', 'err\n\nout\nout', true, true],
    ['echo err >&2', '\nerr', false, true],
    ['echo err >&2; false', 'err', true, true],
    ['false', '(no output)', true, true],
    ['return 1 2>/dev/null; echo out', 'out', false, true],
    ['sleep 0.1 & wait; jobs', '', false, true],
    ['set -e; false && echo unreached', '(no output)', true, true],
    ['IFS=1; (exit 10)', '(no output)', true, true],
    ['echo out \\', 'out', false, true],
    ['exec >/dev/null 2>&1 31>&1; echo hidden', '', false, true],
    ["sh -c '[ -e /dev/fd/30 ] || [ -e /dev/fd/31 ]' || echo out", 'out', false, true],
    ['ulimit -n 20; echo out; false', 'out', true, true],
    ['echo out; exec 2>/dev/null; for fd in {3..40}; do eval "exec $fd>&-"; done; false', 'out', true, false],
    ['[ -t 0 ] || [ -t 1 ] || [ -t 2 ] || read line 2>/dev/null </dev/tty || echo out', 'out', false, true],
    ["printf '😀%.0s' {1..15000}", '😀'.repeat(15_000), false, true],
    ['echo out; exit 0', 'out', false, false],
    ['exit 0', '(no output)', false, false],
    ['echo out; echo err >&2; exit 3', 'err\n\nout', true, false],
    ['echo out; set -e; false', 'out', true, false],
    ["set -e; trap 'echo why' EXIT; false", 'why', true, false],
    ['echo out; kill -9 $$', 'out', true, false],
    ['echo out; sleep 30 & exit 3', 'out', true, false],
  ])('`%s` returns its output, and keeps or ends the shell', async (command, output, isError, kept) => {
    await tool.run({ command: 'KEPT=true' });

    expect(await resultOf(tool.run({ command, timeout_ms: 3_000 }))).toEqual([
      kept ? output : `${output}\n${SHELL_GONE}`,
      isError,
    ]);
    expect(await resultOf(tool.run({ command: 'echo $KEPT; echo err >&2' }))).toEqual(
      kept ? ['true\n\nerr', false] : [COMMAND_NOT_RUN, true],
    );
  });

  test.each(['if then', "echo 'a"])('the syntax error in `%s` keeps the shell', async (command) => {
    const state = await tool.run({ command: STATE });
    expect(await failure(tool.run({ command, timeout_ms: 3_000 }))).toMatch(/syntax error|unexpected EOF/);
    expect(await tool.run({ command: STATE })).toBe(state);
  });

  test.each([
    'touch ran &&',
    'touch ran |',
    'touch ran\necho )',
    "touch ran\necho 'a",
    'touch ran\necho $(',
    'touch ran\na=(1',
    'touch ran\nf() { a+=(1',
    'cat > ran <<EOF\ntext',
  ])('nothing of the malformed command %j runs', async (command) => {
    expect(await failure(tool.run({ command, timeout_ms: 3_000 }))).toMatch(/syntax error|unexpected EOF/);

    expect(fs.readdirSync(dir)).toEqual([]);
    expect([
      ['1', false],
      [COMMAND_NOT_RUN, true],
    ]).toContainEqual(await resultOf(tool.run({ command: 'x=1; echo $x' })));
  });

  test.each(['echo ${a.b}', 'echo $((1 / 0))'])('nothing runs after the failed `%s`', async (command) => {
    await failure(tool.run({ command: `${command}\ntouch ran` }));

    expect(fs.readdirSync(dir)).toEqual([]);
  });

  test('a RETURN trap fires once', async () => {
    expect(await tool.run({ command: "f() { trap 'echo fired' RETURN; }; f" })).toBe('fired');
  });

  test('`set -a` does not export the command', async () => {
    await tool.run({ command: 'set -a' });

    expect(await tool.run({ command: 'env | grep -c the-command; true' })).toBe('0');
  });

  test.each([
    ['declare a=1', 'echo $a', '1'],
    ['set -- a', 'echo $1', 'a'],
    ["trap 'echo caught' ERR", 'false; true', 'caught'],
    ["trap 'n=$((n + 1))' DEBUG", 'n=0; echo $n', '1'],
  ])('`%s` lasts beyond its call', async (setup, command, output) => {
    await tool.run({ command: setup });

    expect(await tool.run({ command })).toBe(output);
  });

  describe.each(['eval', 'command', 'unset', 'printf'])('with `%s`', (name) => {
    test.each([`${name}() { true; }`, `shopt -s expand_aliases; alias ${name}=true`])(
      'replaced by `%s`, commands still run',
      async (setup) => {
        await tool.run({ command: setup, timeout_ms: 3_000 });

        expect(await failure(tool.run({ command: 'echo out; false', timeout_ms: 3_000 }))).toBe('out');
        expect(await failure(tool.run({ command: 'echo )', timeout_ms: 3_000 }))).toMatch(/syntax error/);
      },
    );
  });

  test('close does not run the EXIT trap', async () => {
    await tool.run({ command: "trap 'touch ran' EXIT" });
    const { kill } = process;
    const slowKill = vi.spyOn(process, 'kill').mockImplementation((pid, signal) => {
      spawnSync('sleep', ['0.2']);
      return kill(pid, signal);
    });

    await tool.close?.();

    slowKill.mockRestore();
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  test('the shell does not pass on HISTFILE', async () => {
    tool = betaBashTool({ workdir: dir, env: { HISTFILE: path.join(dir, 'history') } });

    expect(await tool.run({ command: `/bin/bash -c 'echo "[\${HISTFILE-unset}]"'` })).toBe('[]');
  });

  test.each<[string, () => unknown]>([
    ['close', () => tool.close?.()],
    ['a restart', () => tool.run({ restart: true })],
    ['an exit', () => tool.run({ command: 'exit 0' })],
    ['a kill', () => failure(tool.run({ command: 'kill -9 $$' }))],
  ])('%s kills the background jobs', async (_name, end) => {
    const job = await tool.run({ command: 'sleep 30 & echo $!' });
    expect(isRunning(job)).toBe(true);

    await end();

    await expect.poll(() => isRunning(job)).toBe(false);
  });

  test('close does not signal the group of a shell that has exited again', async () => {
    await tool.run({ command: 'sleep 30 & exit 0' });
    const kill = vi.spyOn(process, 'kill');

    await tool.close?.();

    expect(kill).not.toHaveBeenCalled();
    kill.mockRestore();
  });

  test.each([
    ['true', {}],
    ['trap : TERM INT HUP QUIT; for s in TERM INT HUP QUIT; do kill -$s 0; done', {}],
    ['sleep 1.5', { TMOUT: '1', SHELLOPTS: 'errexit' }],
  ])(
    'the command dies with the process that runs the tool, after `%s` with %j',
    async (first, env) => {
      const program = `
        const ts = require('typescript');
        require.extensions['.ts'] = (module, file) => {
          const source = require('fs').readFileSync(file, 'utf8');
          module._compile(ts.transpile(source, { module: 'commonjs', target: 'es2022' }), file);
        };
        const { betaBashTool } = require('./src/tools/agent-toolset/node.ts');
        betaBashTool({ workdir: process.argv[1] }).run({ command: process.argv[2] });`;
      const command = `${first}; sleep 30 & echo $$ $! > pids.tmp; mv pids.tmp pids; wait`;
      const worker = spawn(process.execPath, ['-e', program, dir, command], {
        cwd: path.join(__dirname, '..', '..'),
        env: { ...process.env, ...env },
        stdio: 'ignore',
      });
      await expect.poll(() => fs.existsSync(path.join(dir, 'pids')), { timeout: 20_000 }).toBe(true);
      const pids = fs.readFileSync(path.join(dir, 'pids'), 'utf8').trim().split(' ');
      expect(pids.map(isRunning)).toEqual([true, true]);

      worker.kill('SIGKILL');

      await expect.poll(() => pids.map(isRunning)).toEqual([false, false]);
    },
    30_000,
  );

  test('close leaves no child process', async () => {
    const shells = () =>
      spawnSync('pgrep', ['-P', String(process.pid), 'bash'], { encoding: 'utf8' }).stdout.trim();
    await tool.run({ command: 'true' });
    expect(shells()).not.toBe('');

    await tool.close?.();

    await expect.poll(shells).toBe('');
  });

  test('the first command sees no background job', async () => {
    expect(await tool.run({ command: 'jobs; wait; echo "[$!]"', timeout_ms: 3_000 })).toBe('[]');
  });

  test.each(['set -xv', "trap 'echo $BASH_COMMAND' DEBUG"])(
    'the exit code is read after `%s`',
    async (setup) => {
      await tool.run({ command: setup });
      expect(await failure(tool.run({ command: '(exit 10)', timeout_ms: 3_000 }))).not.toMatch(
        /timed out|__ANT_CMD_/,
      );
      await tool.run({ command: 'true', timeout_ms: 3_000 });
    },
  );

  test('what the shell prints to stderr at its start and around a command is left out', async () => {
    fs.writeFileSync(path.join(dir, 'env'), 'echo starting >&2');
    await tool.close?.();
    tool = betaBashTool({ workdir: dir, env: { BASH_ENV: path.join(dir, 'env') } });

    expect(await tool.run({ command: 'echo out' })).toBe('out');
    await tool.run({ command: 'set -xv' });
    expect(await tool.run({ command: 'true' })).not.toContain('printf');
  });

  test('a missing workdir is an error result', async () => {
    const bash = betaBashTool({ workdir: path.join(dir, 'missing') });
    expect(await failure(bash.run({ command: 'pwd' }))).toMatch(/^bash: could not start/);
    fs.mkdirSync(path.join(dir, 'missing'));
    expect(await bash.run({ command: 'echo ok' })).toBe('ok');
    await bash.close?.();
  });

  test.skipIf(process.platform !== 'linux')('too many open files is an error result', async () => {
    await withNoFilesLeft(async () => {
      expect(await failure(tool.run({ command: 'echo ok' }))).toMatch(/^bash: could not start/);
    });
    expect(await tool.run({ command: 'echo ok' })).toBe('ok');
  });

  describe('long output', () => {
    const LONG = 'seq 20000';
    const full = Array.from({ length: 20_000 }, (_, i) => `${i + 1}\n`).join('');
    const savedFile = (output: unknown) => / saved to: (\S+) — /.exec(String(output))![1]!;
    let ctx: AgentToolContext;

    beforeEach(() => {
      ctx = { workdir: dir };
      tool = betaBashTool(ctx);
      vi.stubEnv('TMPDIR', dir);
    });
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    test.each([
      [`${LONG}; echo err >&2`, `${full}\nerr\n`, 30_000],
      [`${LONG}; echo err >&2; false`, `err\n\n${full}`, 30_000],
      [`${LONG} >&2; echo out`, `out\n\n${full}`, 30_000],
      [`${LONG} >&2; echo out; exit 1`, `${full}\nout\n`, 30_000],
      [`${LONG} >&2; ${LONG} | tr 1 x; false`, `${full}\n${full.replace(/1/g, 'x')}`, 30_000],
      [`${LONG}; echo err >&2; sleep 30`, `err\n\ncommand timed out after 1s\n\n${full}`, 30_000],
      ["printf 'x%.0s' {1..29999}; printf y >&2", `${'x'.repeat(29_999)}\ny`, 30_000],
      ["printf 'x%.0s' {1..29990}; yes '' | head -200", 'x'.repeat(29_990) + '\n'.repeat(200), 30_000],
      ["printf '😀%.0s' {1..15001}", '😀'.repeat(15_001), 30_000],
      ["printf x; printf '😀%.0s' {1..15000}", `x${'😀'.repeat(15_000)}`, 29_999],
    ])('of `%s` is cut, and saved to a private file', async (command, whole, kept) => {
      const [output] = await resultOf(tool.run({ command, timeout_ms: 1_000 }));

      const file = savedFile(output);
      expect(String(output).replace(`\n${SHELL_GONE}`, '')).toBe(
        `${whole.slice(0, kept)}\n\n... [${whole.slice(kept).split('\n').length} lines truncated] ` +
          `Full output saved to: ${file} — use read with view_range to read specific portions. ...`,
      );
      expect(fs.readFileSync(file, 'utf8')).toBe(whole);
      expect(fs.statSync(file).mode & 0o777).toBe(0o600);
      expect(fs.statSync(path.dirname(file)).mode & 0o777).toBe(0o700);
    });

    test.each(['printf x; yes é | head -c 39999999', 'yes é | head -c 39999999 >&2'])(
      'of `%s` is saved up to 32 MiB, without part of a character',
      async (command) => {
        const output = await tool.run({ command });

        expect(output).toContain('... [13318335 lines truncated] First 32 MiB of output saved to: ');
        expect(fs.statSync(savedFile(output)).size).toBe(32 * 1024 * 1024 - 1);
      },
    );

    test('names no file when none can be written', async () => {
      vi.stubEnv('TMPDIR', path.join(dir, 'missing'));
      expect(await tool.run({ command: LONG })).toBe(
        `${full.slice(0, 30_000)}\n\n... [13780 lines truncated] ...`,
      );
    });

    test('leaves no file that could not be completed', async () => {
      const late = path.join(dir, 'late');
      vi.stubEnv('TMPDIR', late);

      const output = await tool.run({ command: `seq 50000; sleep 0.3; mkdir '${late}'` });

      expect(output).toMatch(/ lines truncated\] \.\.\.$/);
      expect(fs.readdirSync(late)).toEqual([]);
    });

    test('read and grep of the same context reach the file outside the workdir', async () => {
      ctx.workdir = fs.mkdtempSync(path.join(dir, 'work-'));
      const file = savedFile(await tool.run({ command: `${LONG}; exit 0` }));
      const input = { file_path: file, view_range: [20_000, 20_000] };

      expect(await betaReadTool(ctx).run(input)).toBe('20000');
      const relative = path.relative(ctx.workdir, file);
      expect(await betaReadTool(ctx).run({ ...input, file_path: relative })).toBe('20000');
      expect(await betaGrepTool(ctx).run({ pattern: '^19999$', path: file })).toContain('19999');
      await expect(betaReadTool({ ...ctx }).run(input)).rejects.toThrow(/outside/);
      await expect(betaReadTool(ctx).run({ file_path: dir })).rejects.toThrow(/outside/);
      await expect(betaWriteTool(ctx).run({ file_path: file, content: '' })).rejects.toThrow(/outside/);
    });

    test('replacing the directory of the file with a symlink gives no access to its target', async () => {
      ctx.workdir = fs.mkdtempSync(path.join(dir, 'work-'));
      fs.writeFileSync(path.join(dir, 'secret'), 'secret');
      const saved = path.dirname(savedFile(await tool.run({ command: LONG })));

      await tool.run({ command: `rm -r ${saved} && ln -s / ${saved}` });

      for (const file of [path.join(dir, 'secret'), path.join(saved, dir, 'secret')]) {
        await expect(betaReadTool(ctx).run({ file_path: file })).rejects.toThrow(/outside/);
        await expect(betaGrepTool(ctx).run({ pattern: 's', path: file })).rejects.toThrow(/outside/);
      }
      expect(await betaWriteTool(ctx).run({ file_path: 'a', content: '' })).toMatch(/^wrote/);
    });

    test('write and edit refuse the file inside the workdir', async () => {
      const file_path = savedFile(await tool.run({ command: "printf 'a%.0s' {1..30000}; echo b" }));

      await expect(betaWriteTool(ctx).run({ file_path, content: '' })).rejects.toThrow(/read-only/);
      await expect(betaEditTool(ctx).run({ file_path, old_string: 'b', new_string: '' })).rejects.toThrow(
        /read-only/,
      );
    });

    test.each([
      { after: 'the next long output', next: () => tool.run({ command: LONG }), left: 1 },
      { after: 'a restart', next: () => tool.run({ restart: true }), left: 0 },
      { after: 'close', next: () => tool.close?.(), left: 0 },
    ])('the file is removed by $after', async ({ next, left }) => {
      const file = savedFile(await tool.run({ command: LONG }));

      await next();

      expect(fs.existsSync(file)).toBe(false);
      expect(fs.readdirSync(dir)).toHaveLength(left);
    });
  });

  test('the spawned shell does not inherit ANTHROPIC_* credential env vars', async () => {
    // The runner process holds Anthropic credentials in ANTHROPIC_* env vars;
    // an unrestricted shell must not be able to read them back out.
    process.env['ANTHROPIC_API_KEY'] = 'sk-ant-should-not-leak';
    const scoped = betaBashTool({ workdir: dir });
    try {
      expect(await scoped.run({ command: 'echo "[$ANTHROPIC_API_KEY]"' })).toBe('[]');
      // Non-credential vars (PATH etc.) still pass through.
      expect(await scoped.run({ command: 'test -n "$PATH" && echo has-path' })).toBe('has-path');
    } finally {
      scoped.close?.();
      delete process.env['ANTHROPIC_API_KEY'];
    }
  });

  test('ctx.env FULLY REPLACES the scrubbed default environment (verbatim, not merged)', async () => {
    // A var that exists in the real process env must NOT leak through when the
    // caller supplies its own env — the mapping is used verbatim.
    process.env['LEAKY_VAR'] = 'should-not-be-visible';
    const scoped = betaBashTool({ workdir: dir, env: { ONLY_THIS: 'yes', PATH: process.env['PATH'] } });
    try {
      expect(await scoped.run({ command: 'echo "[$ONLY_THIS]"' })).toBe('[yes]');
      // Not merged with the scrubbed process env — LEAKY_VAR is absent.
      expect(await scoped.run({ command: 'echo "[$LEAKY_VAR]"' })).toBe('[]');
    } finally {
      scoped.close?.();
      delete process.env['LEAKY_VAR'];
    }
  });

  test('concurrent run() calls are serialized so the shared shells stdin is not interleaved (e.g. BetaToolRunner Promise.all)', async () => {
    // Each call prints a unique marker. With no mutex, both commands write to
    // the same stdin and the sentinel-match logic would attribute output to
    // the wrong call. With the mutex, the second call only runs once the
    // first has finished, so outputs are clean and ordering is stable.
    const results = await Promise.all([
      tool.run({ command: "sleep 0.05; printf 'A'" }),
      tool.run({ command: "sleep 0.05; printf 'B'" }),
    ]);
    expect(results).toEqual(['A', 'B']);
  });

  test('a restart waits for the running command', async () => {
    const first = tool.run({ command: 'X=first; : >running; sleep 0.3; echo $X' });
    await expect.poll(() => fs.existsSync(path.join(dir, 'running'))).toBe(true);
    const second = tool.run({ command: 'echo ${X-second}', restart: true });

    expect(await Promise.all([first, second])).toEqual(['first', 'second']);
  });
});

describeBash('BashSession (direct)', () => {
  let dir: string;
  let session: BashSession;

  beforeEach(() => {
    dir = tmpdir();
    session = new BashSession(dir);
  });
  afterEach(() => {
    session.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test('changing directory persists so a later pwd reports the new location', async () => {
    await session.exec('cd /tmp');
    const r = await session.exec('pwd');
    expect(r.output).toMatch(/\/tmp$/);
  });

  test('a non-zero exit is surfaced via exitCode without throwing', async () => {
    const r = await session.exec('(exit 7)');
    expect(r.exitCode).toBe(7);
  });

  test('exec rejects with a BashTimeoutError carrying the budget when the command exceeds it', async () => {
    const err = await session.exec('sleep 2', { timeoutMs: 200 }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(BashTimeoutError);
    expect((err as BashTimeoutError).timeoutMs).toBe(200);
    expect((err as BashTimeoutError).message).toBe('bash command timed out after 200ms');
    expect(session.closed).toBe(true);
  });

  test('a command that ends the shell resolves with its output, and later calls reject', async () => {
    expect(await session.exec('echo bye; exit 3')).toEqual({ output: 'bye', exitCode: 3 });
    expect(session.closed).toBe(true);
    await expect(session.exec('echo unreachable')).rejects.toThrow('bash session terminated');
  });

  test('close rejects the running exec', async () => {
    setTimeout(() => session.close(), 100);
    await expect(session.exec('sleep 30')).rejects.toThrow('bash session terminated');
  });

  test("an aborted exec rejects with the signal's own reason", async () => {
    const ctrl = new AbortController();
    setTimeout(() => ctrl.abort(), 100);
    const err = await session
      .exec('sleep 2', { signal: ctrl.signal, timeoutMs: 5000 })
      .catch((e: unknown) => e);
    expect(err).toBe(ctrl.signal.reason);
    expect((err as Error).name).toBe('AbortError');
  });

  test('exec against an already-aborted signal rejects with its reason before running', async () => {
    const ctrl = new AbortController();
    ctrl.abort();
    const err = await session.exec('touch ran', { signal: ctrl.signal }).catch((e: unknown) => e);
    expect(err).toBe(ctrl.signal.reason);
    expect(await session.exec('ls')).toEqual({ output: '', exitCode: 0 });
  });

  test("a caller's own abort reason survives, so a timeout signal is not mistaken for a cancel", async () => {
    // `AbortSignal.timeout()` aborts with a 'TimeoutError' reason; matching by
    // reason keeps the distinction that a fixed 'AbortError' name would erase.
    const reason = Object.assign(new Error('deadline'), { name: 'TimeoutError' });
    const ctrl = new AbortController();
    setTimeout(() => ctrl.abort(reason), 100);
    const err = await session
      .exec('sleep 2', { signal: ctrl.signal, timeoutMs: 5000 })
      .catch((e: unknown) => e);
    expect(err).toBe(reason);
    expect((err as Error).name).toBe('TimeoutError');
  });

  test('a command that prints a hardcoded sentinel-like marker cannot truncate its own output or spoof the exit code', async () => {
    const r = await session.exec("printf '__ANT_CMD_DONE__7\\nafter\\n'; (exit 3)");
    expect(r.output).toContain('__ANT_CMD_DONE__7');
    expect(r.output).toContain('after');
    expect(r.exitCode).toBe(3);
  });

  test('a command that reads stdin gets immediate EOF instead of hanging until the timeout', async () => {
    const r = await session.exec('cat; echo done', { timeoutMs: 2000 });
    expect(r.output).toBe('done');
    expect(r.exitCode).toBe(0);
  });

  test('a command that streams more output than the cap is truncated rather than buffered unbounded', async () => {
    const r = await session.exec("head -c 300000 /dev/zero | tr '\\0' a; echo END");
    expect(r.output).toMatch(/^a{30000}\n\n\.\.\. \[2 lines truncated\] Full output saved to: /);
    expect(r.exitCode).toBe(0);
  });
});
