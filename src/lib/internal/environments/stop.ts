import type { Anthropic } from '../../../client';
import type { RequestOptions } from '../../../internal/request-options';
import { withDeadline } from '../../../internal/utils/abort';
import { isStatus } from '../../../internal/utils/backoff';
import { loggerFor } from '../../../internal/utils/log';
import type { BetaSelfHostedWork } from '../../../resources/beta/environments/work';

/** The client's own timeout can be longer than the lease. */
export const WORK_REQUEST_TIMEOUT_MS = 30_000;
const STOP_RETRIES = 5;
const STOP_ATTEMPT_TIMEOUT_MS = 10_000;
const STOP_TIMEOUT_MS = 60_000;

export type WorkItemID = Pick<BetaSelfHostedWork, 'id' | 'environment_id'>;

/** Resolves to its error instead of rejecting, because it runs in `finally` blocks. */
export async function stop(
  client: Anthropic,
  work: WorkItemID,
  requestOptions: RequestOptions | undefined,
  { force }: { force: boolean },
): Promise<unknown> {
  try {
    await withDeadline(STOP_TIMEOUT_MS, (signal) =>
      client.beta.environments.work.stop(
        work.id,
        { environment_id: work.environment_id, force },
        { ...requestOptions, maxRetries: STOP_RETRIES, timeout: STOP_ATTEMPT_TIMEOUT_MS, signal },
      ),
    );
  } catch (e) {
    if (isStatus(e, 409)) return undefined; // Already stopped.
    loggerFor(client).error('stop failed', { work_id: work.id, error: String(e) });
    return e;
  }
  return undefined;
}
