import { APIResource } from '../../../../core/resource';
import * as BetaAPI from '../../beta';
import * as AgentsAPI from './agents';
import { BetaManagedAgentsBedrockAgentListItemsPageCursor } from './agents';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../../core/pagination';
import { buildHeaders } from '../../../../internal/headers';
import { RequestOptions } from '../../../../internal/request-options';
import { startApiCallSpan } from '../../../../internal/tracing';
import { path } from '../../../../internal/utils/path';

export class BedrockVersions extends APIResource {
  /**
   * List Agent Versions
   */
  list(
    agentID: string,
    params: BedrockVersionListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<
    BetaManagedAgentsBedrockAgentListItemsPageCursor,
    AgentsAPI.BetaManagedAgentsBedrockAgentListItem
  > {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList(
      path`/v1/agents/${agentID}/versions`,
      PageCursor<AgentsAPI.BetaManagedAgentsBedrockAgentListItem>,
      {
        query,
        ...options,
        headers: buildHeaders([
          { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
          options?.headers,
        ]),
        __qualifiers: { beta: 'true', bedrock: 'true' },
        __span: startApiCallSpan(this._client, 'anthropic.agents.versions.list', options, {
          route: '/v1/agents/{agent_id}/versions',
          queryParams: ['limit', 'page'],
          attributes: { 'gen_ai.agent.id': agentID },
        }),
      },
    );
  }
}

export interface BedrockVersionListParams extends PageCursorParams {
  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export declare namespace BedrockVersions {
  export { type BedrockVersionListParams as BedrockVersionListParams };
}

export { type BetaManagedAgentsBedrockAgentListItemsPageCursor };
