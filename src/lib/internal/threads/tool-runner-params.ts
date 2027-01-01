import { SDK_HELPER_SYMBOL, wasCreatedByStainlessHelper } from '../../../internal/stainless-helper-header';
import {
  BETA_CLIENT_TOOL_UNION_KEYS,
  type BetaMessageParam,
  type BetaToolUnion,
} from '../../../resources/beta';
import type { BetaMessageThreadFields } from '../../threads/params';
import type { BetaRunnableTool } from '../../tools/BetaRunnableTool';
import type { BetaToolRunnerParams, BetaToolRunnerSettings } from '../../tools/BetaToolRunner';

/**
 * `params` split into the runner's own settings, the `thread` choice, and the params of the thread it runs over. Throws
 * on a `thread` the params type leaves out.
 */
export function splitToolRunnerParams(params: BetaToolRunnerParams): {
  settings: BetaToolRunnerSettings;
  thread: BetaToolRunnerParams['thread'];
  threadParams: BetaMessageThreadFields & { messages: BetaMessageParam[] };
} {
  const { stream, max_iterations, runToolsEagerly, thread, ...threadParams } = params;
  if (thread !== undefined && thread !== false) {
    throw new TypeError(
      '`thread` cannot be set in the params of a tool runner. The runner sets it for each request itself. ' +
        'To run without a message thread, pass `thread: false`.',
    );
  }
  return { settings: { stream, max_iterations, runToolsEagerly }, thread, threadParams };
}

export function toolDefinition(tool: BetaToolUnion | BetaRunnableTool): BetaToolUnion {
  if (!('run' in tool)) {
    return tool;
  }

  const apiKeys: readonly string[] = BETA_CLIENT_TOOL_UNION_KEYS;
  const fields: object = 'toJSON' in tool && typeof tool.toJSON === 'function' ? tool.toJSON() : tool;
  return {
    ...Object.fromEntries(Object.entries(fields).filter(([key]) => apiKeys.includes(key))),
    ...(wasCreatedByStainlessHelper(tool) && { [SDK_HELPER_SYMBOL]: tool[SDK_HELPER_SYMBOL] }),
  } as BetaToolUnion;
}
