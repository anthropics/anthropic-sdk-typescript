vi.mock('@anthropic-ai/sdk/internal/node', () => import('@anthropic-ai/sdk/internal/node.browser'));
vi.mock(
  '@anthropic-ai/sdk/internal/secure-fs/node',
  () => import('@anthropic-ai/sdk/internal/secure-fs/node.browser'),
);

test('helpers/beta/toolsets/node imports in a bundle for browsers, and throws on use', async () => {
  const { BetaNodeFilePolicy } = await import('@anthropic-ai/sdk/helpers/beta/toolsets/node');

  expect(() => new BetaNodeFilePolicy({ uploadRoots: ['/uploads'] })).toThrow(
    'is not available in this environment',
  );
});
