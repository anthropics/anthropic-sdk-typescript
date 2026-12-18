import { ESLint } from 'eslint';

const eslint = new ESLint();

async function rulesBrokenBy(code: string, filePath = 'src/some-file.ts'): Promise<Array<string | null>> {
  const [result] = await eslint.lintText(code, { filePath });
  return result!.messages.map((message) => message.ruleId);
}

// The first run loads the config and the parser, which takes seconds on a busy machine.
beforeAll(() => rulesBrokenBy(''), 60_000);

describe.each([
  {
    rule: 'secure-fs/no-raw-fs',
    module: 'fs',
    ownFile: 'src/internal/secure-fs/node.ts',
    alsoRefused: ["import { readFile } from 'fs/promises';", "export { readFile } from 'node:fs/promises';"],
    alsoAllowed: ["import { Root } from './internal/secure-fs/node';"],
  },
  {
    rule: 'secure-process/no-raw-process',
    module: 'child_process',
    ownFile: 'src/internal/secure-process/node.ts',
    alsoRefused: ["process.kill(1, 'SIGKILL');", "process.execve('/bin/x');"],
    alsoAllowed: ["import { run } from './internal/secure-process/node';", 'process.exit(1);'],
  },
])('$rule', ({ rule, module, ownFile, alsoRefused, alsoAllowed }) => {
  test.each([
    `import * as all from 'node:${module}';`,
    `export { one } from 'node:${module}';`,
    `const all = await import('node:${module}');`,
    `const all = require('${module}');`,
    `import { ${module} } from './internal/node';`,
    `import { ${module} } from './internal/node.js';`,
    `const { ${module} } = await import('./internal/node');`,
    `const { ${module} } = await import('./internal/node.js');`,
    `import * as node from './internal/node';\nnode.${module}.one('x');`,
    ...alsoRefused,
  ])('refuses %s', async (code) => {
    expect(await rulesBrokenBy(code)).toContain(rule);
  });

  test.each([
    `import type { One } from 'node:${module}';`,
    `import type { ${module} } from './internal/node';`,
    "import { path } from './internal/node';",
    `this.${module} = [];`,
    ...alsoAllowed,
  ])('allows %s', async (code) => {
    expect(await rulesBrokenBy(code)).not.toContain(rule);
  });

  test('refuses it in a package under packages/', async () => {
    const broken = await rulesBrokenBy(
      `import * as all from 'node:${module}';`,
      'packages/some-package/src/client.ts',
    );

    expect(broken).toContain(rule);
  });

  test.each([ownFile, 'packages/some-package/src/internal/some-file.ts'])(
    'allows it in %s',
    async (filePath) => {
      expect(await rulesBrokenBy(`export * as all from 'node:${module}';`, filePath)).not.toContain(rule);
    },
  );
});
