import * as fs from 'node:fs';
import * as fsp from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import * as zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import Anthropic from '@anthropic-ai/sdk';
import { extractSkillArchive, setupSkills } from '@anthropic-ai/sdk/tools/agent-toolset/node';
import type {
  BetaManagedAgentsSession,
  BetaManagedAgentsSessionMultiagent as Multiagent,
  BetaManagedAgentsSessionMultiagent20261001 as Multiagent20261001,
  BetaManagedAgentsSessionMultiagentCoordinator as Coordinator,
} from '@anthropic-ai/sdk/resources/beta/sessions/sessions';
import { compareType } from '../utils/typing';

interface ZipEntry {
  name: string;
  body?: string;
  inflatedSize?: number;
  mode?: number;
}

/** Minimal zip writer. */
function makeZip(entries: ZipEntry[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8');
    const body = zlib.deflateRawSync(e.body ?? '');
    const local = Buffer.alloc(30, 0);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, body);
    const central = Buffer.alloc(46, 0);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(e.inflatedSize ?? Buffer.byteLength(e.body ?? ''), 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(e.mode ?? 0o644, 40);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + body.length;
  }
  const end = Buffer.alloc(22, 0);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, end]);
}

/** Every entry under `root` as `[relative path, lstat type]`, sorted. */
function tree(root: string): Array<[string, 'file' | 'dir' | 'other']> {
  const out: Array<[string, 'file' | 'dir' | 'other']> = [];
  const walk = (dir: string) => {
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      const rel = path.relative(root, path.join(dir, d.name));
      out.push([
        rel,
        d.isFile() ? 'file'
        : d.isDirectory() ? 'dir'
        : 'other',
      ]);
      if (d.isDirectory()) walk(path.join(dir, d.name));
    }
  };
  walk(root);
  return out.sort(([a], [b]) => (a < b ? -1 : 1));
}

/**
 * Skill version archives are packaged wrapped in a single directory named
 * after the skill (e.g. `pdf/SKILL.md`). Extraction must strip that wrapper so
 * files land at `dest/SKILL.md`, not the doubled `dest/pdf/SKILL.md` the
 * agent's skill discovery does not find.
 */
describe('extractSkillArchive', () => {
  let work: string;
  let dest: string;

  beforeEach(() => {
    work = fs.mkdtempSync(path.join(os.tmpdir(), 'skilltest-'));
    dest = path.join(work, 'skills', 'pdf');
  });
  afterEach(() => {
    fs.rmSync(work, { recursive: true, force: true });
  });

  /** Lay out `files` under a temp tree, then pack it with the `zip` command. */
  function pack(files: Record<string, string>): Buffer {
    const src = path.join(work, 'src');
    for (const [rel, body] of Object.entries(files)) {
      const p = path.join(src, rel);
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, body);
    }
    return execFileSync('zip', ['-rq', '-', '.'], { cwd: src });
  }

  async function extractInto(buf: Buffer, into: string): Promise<void> {
    await fsp.mkdir(into, { recursive: true });
    await extractSkillArchive(new Response(buf), into);
  }

  test('strips the skill wrapper directory (no doubling)', async () => {
    const body = '# PDF\n'.repeat(1000);
    await extractInto(pack({ 'pdf/SKILL.md': body, 'pdf/scripts/run.py': 'print(1)' }), dest);

    expect(tree(dest)).toEqual([
      ['SKILL.md', 'file'],
      ['scripts', 'dir'],
      ['scripts/run.py', 'file'],
    ]);
    expect(fs.readFileSync(path.join(dest, 'SKILL.md'), 'utf8')).toBe(body);
    expect(fs.readFileSync(path.join(dest, 'scripts', 'run.py'), 'utf8')).toBe('print(1)');
  });

  test('strips a wrapper directory that starts with "./"', async () => {
    await extractInto(makeZip([{ name: './pdf/SKILL.md' }]), dest);

    expect(tree(dest)).toEqual([['SKILL.md', 'file']]);
  });

  test('a flat archive replaces what it brings and leaves the rest of the directory', async () => {
    for (const name of ['scripts/old.py', 'notes.md']) {
      fs.mkdirSync(path.dirname(path.join(dest, name)), { recursive: true });
      fs.writeFileSync(path.join(dest, name), '');
    }
    await extractInto(pack({ 'SKILL.md': '# flat', 'scripts/run.py': 'x' }), dest);

    expect(tree(dest)).toEqual([
      ['SKILL.md', 'file'],
      ['notes.md', 'file'],
      ['scripts', 'dir'],
      ['scripts/run.py', 'file'],
    ]);
  });

  test('a connection that drops during the download raises an APIConnectionError', async () => {
    const dropped = new TypeError('terminated');
    const archive = makeZip([{ name: 'pdf/SKILL.md', body: '# PDF' }]);
    const body = new ReadableStream({
      start: (controller) => controller.enqueue(archive.subarray(0, 100)),
      pull: (controller) => controller.error(dropped),
    });
    await fsp.mkdir(dest, { recursive: true });

    const error = await extractSkillArchive(new Response(body), dest).catch((e) => e);

    expect(error).toBeInstanceOf(Anthropic.APIConnectionError);
    expect(error.cause).toBe(dropped);
    expect(tree(work)).toEqual([
      ['skills', 'dir'],
      ['skills/pdf', 'dir'],
    ]);
  });

  test.each([
    {
      what: 'a member that leads outside',
      archive: () => makeZip([{ name: 'pdf/SKILL.md' }, { name: 'pdf/../up' }]),
      message: 'unsafe path',
    },
    {
      what: 'a member larger than it declares',
      archive: () => makeZip([{ name: 'pdf/SKILL.md', body: '# PDF', inflatedSize: 4 }]),
      message: 'cannot extract the skill archive',
    },
    {
      what: 'a zip64 archive',
      archive: () => makeZip([{ name: 'pdf/SKILL.md', inflatedSize: 0xffffffff }]),
      message: 'zip64',
    },
    {
      what: 'a tar archive',
      archive: () => zlib.gzipSync(Buffer.alloc(10240)),
      message: 'not a zip archive',
    },
  ])('refuses $what', async ({ archive, message }) => {
    const error = await extractInto(archive(), dest).catch((e) => e);

    expect(error).toBeInstanceOf(Anthropic.AnthropicError);
    expect(error.message).toContain(message);

    expect(tree(work)).toEqual([
      ['skills', 'dir'],
      ['skills/pdf', 'dir'],
    ]);
  });

  test.skipIf(process.platform === 'win32')('keeps only the executable bit of a mode', async () => {
    await extractInto(
      makeZip([
        { name: 'pdf/SKILL.md', mode: 0o666 },
        { name: 'pdf/run.sh', mode: 0o4755 },
      ]),
      dest,
    );

    const mode = (name: string) => fs.statSync(path.join(dest, name)).mode & 0o7777;
    expect(mode('SKILL.md')).toBe(0o600);
    expect(mode('run.sh')).toBe(0o700);
  });
});

/**
 * `setupSkills` prefers the already-fetched session. `sessionId` is the
 * deprecated back-compat path: it still works, it warns, and it costs the
 * extra `sessions.retrieve` the warning names.
 */
describe('setupSkills session resolution', () => {
  function fakeClient(): { client: Anthropic; retrieves: string[]; logs: string[] } {
    const retrieves: string[] = [];
    const logs: string[] = [];
    const logAll = (...args: unknown[]) => logs.push(args.map((a) => JSON.stringify(a)).join(' '));
    const client = {
      logger: { error: logAll, warn: logAll, info: logAll, debug: logAll },
      logLevel: 'debug',
      beta: {
        sessions: {
          retrieve: async (sessionId: string) => {
            retrieves.push(sessionId);
            return { agent: { skills: [] } };
          },
        },
      },
    };
    return { client: client as never, retrieves, logs };
  }

  const session = { agent: { skills: [] } } as unknown as BetaManagedAgentsSession;

  it('is a no-op without a client, or with neither session nor sessionId', async () => {
    const { retrieves } = fakeClient();
    await setupSkills({ workdir: '/tmp', session });
    const { client, retrieves: r2 } = fakeClient();
    await setupSkills({ workdir: '/tmp', client });
    expect(retrieves).toEqual([]);
    expect(r2).toEqual([]);
  });

  it('uses ctx.session without fetching, and says nothing', async () => {
    const { client, retrieves, logs } = fakeClient();
    await setupSkills({ workdir: '/tmp', client, session });
    expect(retrieves).toEqual([]);
    expect(logs.join('\n')).not.toContain('deprecated');
  });

  it('fetches for the deprecated sessionId, warning about the extra round trip', async () => {
    const { client, retrieves, logs } = fakeClient();
    await setupSkills({ workdir: '/tmp', client, sessionId: 's1' });
    expect(retrieves).toEqual(['s1']);
    expect(logs.join('\n')).toContain('sessionId is deprecated');
    expect(logs.join('\n')).toContain('extra session fetch');
  });

  it('prefers session over sessionId, and never fetches', async () => {
    const { client, retrieves, logs } = fakeClient();
    await setupSkills({ workdir: '/tmp', client, session, sessionId: 's1' });
    expect(retrieves).toEqual([]);
    expect(logs.join('\n')).not.toContain('deprecated');
  });
});

// If this does not compile, update `skillsWithSubagents` in `skills.ts`.
test('setupSkills knows every place of `multiagent` that can have skills', () => {
  compareType<Multiagent['type'], 'coordinator' | 'multiagent_20261001'>(true);
  compareType<keyof Coordinator, 'type' | 'agents'>(true);
  compareType<Coordinator['agents'][number]['type'], 'agent' | 'advisor'>(true);
  compareType<keyof Multiagent20261001, 'type' | 'advisor' | 'subagents' | 'workflows'>(true);
  compareType<Multiagent20261001['subagents' | 'workflows']['type'], 'enabled' | 'disabled'>(true);
});

test.each<{ broken: string[]; kept: string; warned: string[]; left: string[] }>([
  { broken: [], kept: 'skill_1', warned: ['skill_2', 'skill_3'], left: [] },
  { broken: ['skill_1'], kept: 'skill_2', warned: ['skill_1', 'skill_3'], left: [] },
  {
    broken: ['skill_1', 'skill_2'],
    kept: 'earlier',
    warned: ['skill_1', 'skill_2', 'skill_3'],
    left: ['pdf'],
  },
])(
  'of a folder and two skills with its name, $kept is kept when $broken cannot be extracted',
  async ({ broken, kept, warned, left }) => {
    const workdir = fs.mkdtempSync(path.join(os.tmpdir(), 'skilltest-'));
    const skills = path.join(workdir, 'skills');
    fs.mkdirSync(path.join(skills, 'pdf', 'earlier'), { recursive: true });
    const warn = vi.fn();
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      logger: { ...console, warn },
      fetch: async (url) => {
        const { pathname } = new URL(String(url));
        const id = pathname.split('/')[3]!;
        const name = { skill_0: 'other', skill_3: 'other/../pdf' }[id] ?? 'pdf';
        if (!pathname.endsWith('/content')) return Response.json({ id: 'skillver_123', name });
        return new Response(broken.includes(id) ? 'broken' : makeZip([{ name: id }]));
      },
    });
    const agent = { skills: [0, 1, 2, 3].map((n) => ({ skill_id: `skill_${n}`, version: 'latest' })) };

    try {
      const cleanup = await setupSkills({ workdir, client, session: { agent } as BetaManagedAgentsSession });

      expect(fs.readdirSync(skills)).toEqual(['other', 'pdf']);
      expect(fs.readdirSync(path.join(skills, 'pdf'))).toEqual([kept]);
      expect(warn.mock.calls.map(([, fields]) => fields.skill_id)).toEqual(warned);
      await cleanup();
      expect(fs.readdirSync(skills)).toEqual(left);
    } finally {
      fs.rmSync(workdir, { recursive: true, force: true });
    }
  },
);

test('setupSkills does not follow a link at `skills` that leads outside the workdir', async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'skilltest-'));
  const [workdir, outside] = [path.join(work, 'workdir'), path.join(work, 'outside')];
  fs.mkdirSync(workdir);
  fs.mkdirSync(outside);
  fs.symlinkSync('../outside', path.join(workdir, 'skills'));
  const warn = vi.fn();
  const client = new Anthropic({
    apiKey: 'my-anthropic-api-key',
    logger: { ...console, warn },
    fetch: async (url) =>
      String(url).includes('/content') ?
        new Response(makeZip([{ name: 'pdf/SKILL.md' }]))
      : Response.json({ id: 'skillver_123', name: 'pdf' }),
  });
  const agent = { skills: [{ skill_id: 'skill_1', version: 'latest' }] };

  try {
    await setupSkills({ workdir, client, session: { agent } as BetaManagedAgentsSession });

    expect(warn).toHaveBeenCalledOnce();
    expect(fs.readdirSync(outside)).toEqual([]);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

describe('setupSkills version resolution', () => {
  it('retrieves by the configured version and downloads by the returned id', async () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'skilltest-'));
    try {
      const retrieves: string[] = [];
      const downloads: string[] = [];
      const client = {
        logger: { error: () => {}, warn: () => {}, info: () => {}, debug: () => {} },
        beta: {
          skills: {
            versions: {
              retrieve: async (version: string, params: { skill_id: string }) => {
                retrieves.push(`${params.skill_id}@${version}`);
                return { id: 'skillver_123', name: 'pdf' };
              },
              download: async (version: string, params: { skill_id: string }) => {
                downloads.push(`${params.skill_id}@${version}`);
                return new Response(makeZip([{ name: 'pdf/SKILL.md', body: '# PDF' }]));
              },
            },
          },
        },
      };
      const session = {
        agent: { skills: [{ skill_id: 'skill_01', version: 'latest' }] },
      } as unknown as BetaManagedAgentsSession;
      const cleanup = await setupSkills({ workdir: work, client: client as never, session });
      expect(retrieves).toEqual(['skill_01@latest']);
      expect(downloads).toEqual(['skill_01@skillver_123']);
      expect(fs.readFileSync(path.join(work, 'skills', 'pdf', 'SKILL.md'), 'utf8')).toBe('# PDF');
      await cleanup();
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
  });
});
