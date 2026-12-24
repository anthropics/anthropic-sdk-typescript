import { call } from '../tools/fake-sessions-api';
import { requiringAction, run } from './schedules';

vi.mock(
  '@anthropic-ai/sdk/tools/agent-toolset/node',
  () => import('@anthropic-ai/sdk/tools/agent-toolset/node.browser'),
);

test('custom tools run in a bundle for browsers when memory is off', async () => {
  const trace = await run(requiringAction([call('a')]), { until: 5_000, memorySyncIntervalMs: null });

  expect(trace.started).toEqual([['a', 'a']]);
  expect(trace.logged).toContain('skill setup failed');
});
