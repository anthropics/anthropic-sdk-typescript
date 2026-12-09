import * as real from '@anthropic-ai/sdk/internal/builtins/node';

const importNeutral = () => {
  vi.resetModules();
  return import('@anthropic-ai/sdk/internal/builtins/neutral');
};

afterEach(() => vi.unstubAllGlobals());

describe('internal/builtins/neutral', () => {
  test('has the built-ins of a Node-compatible runtime', async () => {
    const neutral = await importNeutral();

    expect(Object.keys(neutral).sort()).toEqual(Object.keys(real).sort());
    expect(neutral.path.join).toBe(real.path.join);
  });

  test('throws only on use in any other runtime', async () => {
    vi.stubGlobal('process', undefined);
    const neutral = await importNeutral();

    expect(() => neutral.path.join).toThrow('`path.join` is not available in this environment');
  });
});
