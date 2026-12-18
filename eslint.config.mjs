// @ts-check
import fs from 'node:fs';
import { builtinModules } from 'node:module';
import tseslint from 'typescript-eslint';
import unusedImports from 'eslint-plugin-unused-imports';

// `src/` must load on non-Node runtimes; Node built-ins may only be imported from modules the
// package.json `browser` field swaps for a stub (e.g. src/internal/node.ts).
const pkg = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf-8'));
const nodeOnlyFiles = Object.entries(pkg.browser ?? {})
  .filter(([from, to]) => typeof to === 'string' && to !== from)
  .map(([from]) => 'src/' + from.replace(/^\.\//, '').replace(/\.[cm]?js$/, '.ts'));
const builtinRoots = [...new Set(builtinModules.map((m) => m.replace(/^node:/, '').split('/')[0]))];
// `\u002F` instead of `/` keeps the same source valid inside an esquery `/.../` selector.
const NODE_BUILTIN = `^(?:node:|(?:${builtinRoots.join('|')})(?:$|\\u002F))`;
const NODE_BUILTIN_MESSAGE =
  'Import Node built-ins through `./internal/node` (stubbed for browsers via the package.json `browser` field) instead of directly.';
// ESLint keeps one set of options per rule and file, so each ban is a rule of its own.
const restrictedSyntax = {
  meta: { schema: false },
  create: (context) =>
    Object.fromEntries(
      context.options.map(({ selector, message }) => [selector, (node) => context.report({ node, message })]),
    ),
};
const FS = '^(?:node:)?fs(?:$|\\u002F)';
const CHILD_PROCESS = '^(?:node:)?child_process$';
const ban = (message, selectors) => ['error', ...selectors.map((selector) => ({ selector, message }))];
const everywhereBut = (...files) => ({
  files: ['src/**', 'packages/*/src/**'],
  // A package may hold `src/internal` again, as a link or a copy.
  ignores: ['src/internal/builtins/node.ts', 'packages/*/src/internal/**', ...files],
});
const reaching = (module, member) => [
  `:matches(ImportDeclaration, ExportNamedDeclaration, ExportAllDeclaration)[importKind!='type'][exportKind!='type'][source.value=/${module}/]`,
  `ImportExpression[source.value=/${module}/]`,
  `CallExpression[callee.name='require'][arguments.0.value=/${module}/]`,
  `ImportDeclaration[importKind!='type'][source.value=/\\u002Fnode(?:\\.[cm]?[jt]s)?$/] > ImportSpecifier[importKind!='type'][imported.name='${member}']`,
  `VariableDeclarator[init.argument.source.value=/\\u002Fnode(?:\\.[cm]?[jt]s)?$/] > ObjectPattern > Property[key.name='${member}']`,
  `MemberExpression[property.name='${member}'][object.type!='ThisExpression']`,
];

export default tseslint.config(
  {
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { sourceType: 'module' },
    },
    files: ['**/*.ts', '**/*.mts', '**/*.cts', '**/*.js', '**/*.mjs', '**/*.cjs'],
    ignores: ['dist/', 'dist-internal/'],
    plugins: {
      '@typescript-eslint': tseslint.plugin,
      'unused-imports': unusedImports,
      'secure-fs': { rules: { 'no-raw-fs': restrictedSyntax } },
      'secure-process': { rules: { 'no-raw-process': restrictedSyntax } },
    },
    rules: {
      'no-unused-vars': 'off',
      'unused-imports/no-unused-imports': 'error',
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: `^@anthropic-ai/sdk(?!/internal/builtins/node$)(/.*)?`,
              message: 'Use a relative import, not a package import.',
            },
          ],
        },
      ],
    },
  },
  {
    ...everywhereBut(
      // The files that may use `fs`, one on each line.
      'src/internal/secure-fs/**',
      // It reads `/proc`, and looks programs up on the `PATH`.
      'src/internal/secure-process/**',
    ),
    rules: {
      'secure-fs/no-raw-fs': ban('Use `./internal/secure-fs/node` instead of `fs`.', reaching(FS, 'fs')),
    },
  },
  {
    ...everywhereBut(
      // The files that may start and signal processes themselves, one on each line.
      'src/internal/secure-process/**',
    ),
    rules: {
      'secure-process/no-raw-process': ban(
        'Use `./internal/secure-process/node` instead of `child_process` or `process.kill`.',
        [
          ...reaching(CHILD_PROCESS, 'child_process'),
          `MemberExpression[object.name='process'][property.name=/^(kill|execve)$/]`,
        ],
      ),
    },
  },
  {
    files: ['src/**'],
    ignores: [...new Set(nodeOnlyFiles)],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        { patterns: [{ regex: NODE_BUILTIN, allowTypeImports: true, message: NODE_BUILTIN_MESSAGE }] },
      ],
      'no-restricted-syntax': [
        'error',
        { selector: `ImportExpression[source.value=/${NODE_BUILTIN}/]`, message: NODE_BUILTIN_MESSAGE },
        {
          selector: `CallExpression[callee.name='require'][arguments.0.value=/${NODE_BUILTIN}/]`,
          message: NODE_BUILTIN_MESSAGE,
        },
      ],
    },
  },
  {
    files: ['tests/**', 'examples/**', 'packages/**', 'ecosystem-tests/**'],
    rules: {
      'no-restricted-imports': 'off',
    },
  },
);
