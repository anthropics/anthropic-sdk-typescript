import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ts from 'typescript';

test('fetchOptions uses the resolved fetch types without merging other copies from ancestor folders', () => {
  const home = mkdtempSync(join(tmpdir(), 'sdk-fetch-options-'));
  try {
    const app = join(home, 'work', 'app');
    const internal = join(app, 'node_modules', '@anthropic-ai', 'sdk', 'internal');
    mkdirSync(internal, { recursive: true });
    copyFileSync('src/internal/types.ts', join(internal, 'types.ts'));

    function requestInit(root: string, pkg: string, field: string) {
      const dir = join(root, 'node_modules', pkg);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'index.d.ts'), `export interface RequestInit { ${field}: string }`);
    }

    requestInit(home, 'undici-types', 'unrelated');
    requestInit(home, 'undici', 'otherDispatcher');
    requestInit(app, 'undici', 'dispatcher');
    requestInit(app, 'node-fetch', 'agent');

    const entry = join(app, 'app.ts');
    writeFileSync(
      entry,
      `
      import type { MergedRequestInit } from '@anthropic-ai/sdk/internal/types';
      const node: MergedRequestInit = { dispatcher: 'local' };
      const fallback: MergedRequestInit = { agent: 'local' };
      const web: MergedRequestInit = { redirect: 'follow' };
      // @ts-expect-error an unrelated copy of undici-types cannot add options
      const leaked: MergedRequestInit = { unrelated: 'x' };
      // @ts-expect-error the local undici shadows the ancestor's copy
      const shadowed: MergedRequestInit = { otherDispatcher: 'x' };
    `,
    );
    const program = ts.createProgram([entry], {
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      target: ts.ScriptTarget.ES2022,
      types: [],
      strict: true,
      noEmit: true,
    });
    expect(ts.getPreEmitDiagnostics(program).map((d) => d.messageText)).toEqual([]);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});
