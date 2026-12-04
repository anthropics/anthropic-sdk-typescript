import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  isInside,
  isWithin,
  isWithinAnyCase,
  isWithinFolded,
} from '@anthropic-ai/sdk/tools/agent-toolset/fs-util';

const rules = vi.hoisted(() => ({ windows: true }));

vi.mock('@anthropic-ai/sdk/internal/node', async (original) => ({
  ...(await original<typeof import('@anthropic-ai/sdk/internal/node')>()),
  get path() {
    return rules.windows ? path.win32 : path.posix;
  },
}));

describe('with Windows path rules', () => {
  test.each([
    ['KELVIN SIGN for k', 'C:\\w\\k', 'C:\\w\\\u212a\\x'],
    ['I WITH DOT ABOVE for i and a combining dot', 'C:\\w\\i\u0307', 'C:\\w\\\u0130\\x'],
    ['K for k', 'C:\\w\\k', 'C:\\w\\K\\x'],
  ])('%s: only isWithinAnyCase counts the other directory as inside', (_, root, p) => {
    expect(isWithin(root, p)).toBe(false);
    expect(isWithinAnyCase(root, p)).toBe(true);
  });

  test.each([
    ['C:\\w', 'C:\\w', true],
    ['C:\\w', 'C:\\w\\x\\y', true],
    ['C:\\', 'C:\\w', true],
    ['\\\\host\\share\\', '\\\\host\\share\\w', true],
    ['C:\\w', 'C:\\w2', false],
    ['C:\\w', 'C:\\', false],
    ['C:\\w', 'D:\\w\\x', false],
    ['C:\\w', 'C:\\w\\..\\x', false],
    ['C:\\w\\', 'C:\\w', true],
    ['C:\\w\\.\\', 'C:/w/x', true],
  ])('isWithin(%j, %j) is %j', (root, p, expected) => {
    expect(isWithin(root, p)).toBe(expected);
    expect(isWithinAnyCase(root, p)).toBe(expected);
  });

  test.each([
    ['C:\\', 'c:\\dl', true],
    ['\\\\HOST\\share\\', '\\\\host\\share\\dl', true],
    ['C:\\w', 'c:\\w2', false],
    ['C:\\', 'D:\\dl', false],
  ])('isWithinFolded(%j, %j) is %j', (root, p, expected) => {
    expect(isWithinFolded(root, p)).toBe(expected);
  });

  test.each([
    ['every file has the ID 0', async () => ({ dev: 1n, ino: 0n })],
    ['every file has the ID -1', async () => ({ dev: 1n, ino: -1n })],
    ['every file has the ID -1, unsigned', async () => ({ dev: 1n, ino: 0xffff_ffff_ffff_ffffn })],
  ])('where %s, isInside compares the names', async (_, answer) => {
    const lstat = vi.spyOn(fs.promises, 'lstat').mockImplementation(answer as any);
    onTestFinished(() => lstat.mockRestore());

    expect(await isInside('C:\\w\\caf\u00e9', 'C:\\w\\cafe\u0301\\x')).toBe(true);
    expect(await isInside('C:\\w\\caf\u00e9', 'C:\\w\\b\\x')).toBe(false);
  });

  test('isInside compares made-up IDs on drives that are spelled differently', async () => {
    let ino = 1n;
    const spies = [
      vi.spyOn(fs.promises, 'lstat').mockImplementation((async () => ({ dev: 1n, ino: ino++ })) as any),
      vi.spyOn(fs.promises, 'readdir').mockResolvedValue(['caf\u00e9'] as any),
    ];
    onTestFinished(() => spies.forEach((spy) => spy.mockRestore()));

    expect(await isInside('C:\\caf\u00e9', 'c:\\cafe\u0301\\x')).toBe(true);
  });
});

describe('with POSIX path rules', () => {
  beforeAll(() => {
    rules.windows = false;
  });
  afterAll(() => {
    rules.windows = true;
  });

  test.each([
    ['/w', '/w/.\u200c./rg'],
    ['/w', '/w/.\u200c/rg'],
    ['/w', '/w/\u200c/rg'],
    ['/', '/\u200c/rg'],
    ['/w/up', '/w/.\u200c/up/dl'],
    ['/w/up', '/w/\u200c/up/dl'],
    ['/w/up', '/w/x/.\u200c./up/dl'],
    ['/w/.\u200c/up', '/w/up/dl'],
    ['/w/x/.\u200c./up', '/w/up/dl'],
  ])('a folder in %j stays inside it when its name folds away (%j)', (root, p) => {
    expect(isWithinFolded(root, p)).toBe(true);
  });

  test.each([
    ['/a', '/a/b', true],
    ['/a', '/a/../b', false],
    ['/a/', '/a', true],
    ['/a/./', '/a//b', true],
    ['/a', '/A/b', false],
  ])('isWithin(%j, %j) is %j', (root, p, expected) => {
    expect(isWithin(root, p)).toBe(expected);
    expect(isWithinAnyCase(root, p)).toBe(expected);
  });
});
