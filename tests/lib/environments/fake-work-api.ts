import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { vi } from 'vitest';
import { APIError } from '@anthropic-ai/sdk';
import type { BetaSelfHostedWork } from '@anthropic-ai/sdk/resources/beta/environments/work';
import {
  Disabled,
  FakeSession,
  MIN_LATENCY,
  error,
  requireEnabled,
  roughly,
  type Action as SessionAction,
  type Connection,
  type Event,
} from '../tools/fake-sessions-api';
import { fakeAnthropic } from '../tools/memory-sync/fake-anthropic';

export const ENVIRONMENT = 'env_1';
export const ENVIRONMENT_KEY = 'env_key';
/** A work item has the ID of its session. Only this session exists in the Sessions API. */
export const SESSION = 'sesn_1';

const TOKEN_LIFE = 3_600_000;
const REDELIVERY_MS = 5_000;
const MAX_DELIVERIES = 3;
const INPUT_INTERVAL = 60_000;
const UNCLAIMED_LIMIT = 600_000;
const EPOCH = Date.UTC(2026, 0, 1);

/**
 * A status, `reset` (a connection error), `hang` (no response until the request times out), `endless` (a response
 * whose body never completes), `cut_off` (a response whose body breaks), `half_json` (a body that ends early),
 * `html` or `html_413` (the page of a proxy, with a 200 or a 413), `bug` (an error that no API failure throws), or
 * `null` to let the request through.
 */
export type Fault =
  | number
  | 'reset'
  | 'hang'
  | 'endless'
  | 'cut_off'
  | 'half_json'
  | 'html'
  | 'html_413'
  | 'bug'
  | null;

/** Responses that the API reference does not specify, so that a client has to handle each. */
export interface Variant {
  ttlSeconds: number;
  emptyPollMs: number;
  issuesTokens: boolean;
  /** A heartbeat may expect the time of any heartbeat since the ack. */
  acceptsEarlierHeartbeat: boolean;
  /** The token of an earlier delivery gets 412 for a heartbeat, and its stop does nothing. */
  rejectsEarlierTokens: boolean;
  /** A poll starts the lease, and the heartbeats of its token are not compared. Needs `rejectsEarlierTokens`. */
  pollClaims: boolean;
  /** An item whose token is about to expire becomes `stopping`. */
  stopsBeforeTokenExpiry: boolean;
  /** An item that becomes `stopped` while its session is running or waits for a result is queued again, up to a limit. */
  requeuesUnfinished: boolean;
}

const DEFAULT_VARIANT: Variant = {
  ttlSeconds: 300,
  emptyPollMs: 100,
  issuesTokens: true,
  acceptsEarlierHeartbeat: false,
  rejectsEarlierTokens: false,
  pollClaims: false,
  stopsBeforeTokenExpiry: false,
  requeuesUnfinished: false,
};

export class Item {
  state = 'queued';
  inQueue = true;
  polls: number[] = [];
  ackedAt: number | undefined;
  claimedByPoll = false;
  lastHeartbeat: number | undefined;
  /** The client whose claim, ack or heartbeat took effect last in this delivery. No response shows it. */
  holder: string | undefined;

  constructor(
    readonly id: string,
    readonly data: unknown,
    readonly delivery = 0,
  ) {}

  get leaseStart(): number | undefined {
    return this.lastHeartbeat ?? (this.claimedByPoll ? this.ackedAt : undefined);
  }
}

interface Token {
  delivery: number;
  expiresAt: number;
}

interface Reply {
  status: number;
  body: any;
  headers?: Record<string, string>;
}

export class Request {
  status: number | string = 'cancelled';
  respondedAt = Infinity;
  /** Set whether or not the client got the response. */
  body: any;
  delivery: number | undefined;
  stream: Connection | undefined;
  readonly kind: string;
  readonly headers: Headers;

  constructor(
    readonly at: number,
    readonly client: string,
    readonly url: URL,
    readonly init: RequestInit,
  ) {
    this.kind = kindOf(init.method, url);
    this.headers = new Headers(init.headers);
  }

  get credential(): string {
    return (this.headers.get('authorization') ?? '').replace(/^Bearer /, '');
  }

  get expected(): string | null {
    return this.url.searchParams.get('expected_last_heartbeat');
  }

  get sent(): any {
    return JSON.parse(String(this.init.body ?? '{}'));
  }
}

type ApiAction = keyof {
  [K in keyof FakeApi as FakeApi[K] extends (...args: never[]) => void ? K : never]: true;
};
export type Action =
  | { [K in ApiAction]: [K, ...Parameters<FakeApi[K]>] }[ApiAction]
  | Exclude<SessionAction, ['fail', ...unknown[]] | ['abort']>
  | ['cancel', client: string];

/** Times are milliseconds since the clients started. */
export class Trace {
  steps: Array<[number, ...Action]> = [];
  requests: Request[] = [];
  starts: Array<{ at: number; worker: string; id: string }> = [];
  items: BetaSelfHostedWork[] = [];
  blocked: Array<{ start: number; end: number }> = [];
  cancelledAt: Record<string, number> = {};
  exited: Record<string, number> = {};
  errors: Record<string, unknown> = {};
  logs: string[] = [];

  constructor(readonly api: FakeApi) {}

  get started() {
    return this.starts.map(({ worker, id }) => [worker, id]);
  }

  get yielded() {
    return this.items.map((item) => item.id);
  }

  get kinds() {
    return this.requests.map((request) => request.kind);
  }

  get logged() {
    return this.logs.join('\n');
  }

  of(...kinds: string[]) {
    return this.requests.filter((request) => kinds.includes(request.kind));
  }

  timesRoughly(kind: string) {
    return this.of(kind).map((request) => roughly(request.at));
  }

  statuses(kind: string) {
    return this.of(kind).map((request) => request.status);
  }

  valuesOf(header: string) {
    return [...new Set(this.requests.map((request) => request.headers.get(header)))];
  }
}

export class FakeApi {
  variant: Variant;
  readonly latency: number;
  readonly session: FakeSession;
  readonly trace = new Trace(this);
  readonly items: Map<string, Item>;
  readonly tokens = new Map<string, Token>();
  /** What went wrong in the fake, which a client would report as a connection error. */
  readonly bugs: unknown[] = [];

  readonly #memoryApi = fakeAnthropic({});
  #secret: (token: string) => unknown = secretOf;
  #faults = new Map<string, Array<{ fault: Fault; applied: boolean }>>();
  #disconnectedUntil = new Map<string, number>();
  #inputAt = -Infinity;

  constructor({ variant = {} as Partial<Variant>, latency = 0, items = [SESSION] } = {}) {
    this.variant = { ...DEFAULT_VARIANT, ...variant };
    this.latency = latency;
    this.session = new FakeSession({ latency });
    this.session.retrievedFields = { agent: { skills: [], multiagent: null }, resources: [] };
    this.items = new Map(items.map((id) => [id, new Item(id, { type: 'session', id })]));
  }

  get item(): Item {
    return this.items.get(SESSION)!;
  }

  get memory() {
    return this.#memoryApi.server;
  }

  get sessionWaitsForResult(): boolean {
    const threads = Object.values(this.session.threads);
    return this.session.state === 'live' && threads.some((thread) => thread.status === 'requires_action');
  }

  now(): number {
    return this.session.now();
  }

  message(): void {
    requireEnabled(this.session.state === 'live');
    if (!ifEnabled(() => this.session.startTurn())) this.session.sendMessage();
    this.userInput();
  }

  /** One soon after another does nothing. */
  userInput(): void {
    if (this.now() - this.#inputAt < INPUT_INTERVAL) return;
    this.#inputAt = this.now();

    if (this.item.state === 'stopped') this.#requeue(this.item);
  }

  stopFromOutside(force = false): void {
    this.#handleStop(this.item, force, undefined);
  }

  otherWorkerClaims(): void {
    requireEnabled(this.#handleAck(this.item, 'other').status === 200);
    this.#handleHeartbeat(this.item, 'other', 'NO_HEARTBEAT', undefined);
  }

  /** The token of the item is `token_0`. */
  dispatch(): void {
    this.#handlePoll('dispatcher');
    this.#handleAck(this.item, 'dispatcher');
  }

  enqueue(id: string, data: unknown = { type: 'session', id }): void {
    this.items.set(id, new Item(id, data));
  }

  attachSkills(...ids: string[]): void {
    this.session.retrievedFields['agent'].skills = ids.map((id) => skill(id));
  }

  setMultiagent(multiagent: unknown): void {
    this.session.retrievedFields['agent'].multiagent = multiagent;
  }

  attachMemory(files: Record<string, string>, mountPath: string | null, access = 'read_write'): void {
    const store = { memory_store_id: 'memstore_notes', mount_path: mountPath, access };
    this.session.retrievedFields['resources'] = [{ type: 'memory_store', ...store }];
    Object.assign(this.memory.files, files);
  }

  writeFile(file: string, text: string): void {
    fs.writeFileSync(file, text);
  }

  removeFile(file: string): void {
    fs.rmSync(file, { recursive: true });
  }

  expireLease(): void {
    const { state, leaseStart, ackedAt } = this.item;
    if (leaseStart === undefined) {
      requireEnabled(state === 'starting' && this.now() - ackedAt! >= UNCLAIMED_LIMIT);
    } else {
      requireEnabled(state !== 'stopped' && this.now() - leaseStart >= this.variant.ttlSeconds * 1000);
    }
    this.#stop(this.item);
  }

  setTtl(ttlSeconds: number): void {
    this.variant = { ...this.variant, ttlSeconds };
  }

  expireTokens(inMs = 0): void {
    for (const token of this.tokens.values()) token.expiresAt = Math.min(token.expiresAt, this.now() + inMs);
  }

  setSecret(secret: unknown): void {
    this.#secret = () => secret;
  }

  /** With `applied`, the API handles the requests first. */
  fail(client: string, kind: string, fault: Fault, times = 1, applied = false): void {
    const faults = this.#faults.get(`${client} ${kind}`) ?? [];
    this.#faults.set(`${client} ${kind}`, [...faults, ...Array(times).fill({ fault, applied })]);
  }

  disconnect(client: string, ms: number): void {
    this.#disconnectedUntil.set(client, Math.max(this.#disconnectedUntil.get(client) ?? 0, this.now() + ms));
    for (const request of this.trace.of('stream')) {
      if (request.client === client) request.stream?.push('reset');
    }
  }

  clearFaults(): void {
    this.#faults.clear();
    this.#disconnectedUntil.clear();
  }

  blockEventLoop(ms: number): void {
    this.trace.blocked.push({ start: this.now(), end: this.now() + ms });
    vi.advanceTimersByTime(ms);
  }

  changeSystemTime(byMs: number): void {
    vi.setSystemTime(Date.now() + byMs);
  }

  fetchFor(client: string) {
    return (url: string | URL | globalThis.Request, init: RequestInit = {}) =>
      this.#handle(new Request(this.now(), client, new URL(String(url)), init));
  }

  async #handle(request: Request): Promise<Response> {
    const { client, kind, init } = request;
    const signal = init.signal!;
    this.trace.requests.push(request);
    const disconnected = this.now() < (this.#disconnectedUntil.get(client) ?? 0);
    let { fault, applied } =
      disconnected ?
        { fault: 'reset' as const, applied: false }
      : this.#faults.get(`${client} ${kind}`)?.shift() ?? { fault: null, applied: false };

    let response: Response | undefined;
    try {
      if (fault === null || applied) response = await this.#respond(request);
      else await wait(this.latency + MIN_LATENCY, signal);
      if (!request.stream && this.trace.blocked.some(({ start }) => request.at <= start)) fault = 'reset';
      request.status = fault ?? response!.status;
      if (fault === 'hang') await wait(Infinity, signal);
    } catch (e) {
      if (!signal.aborted) this.bugs.push(e);
      throw e;
    } finally {
      request.respondedAt = this.now();
    }

    if (fault === 'endless') return new Response(endlessBody(signal), { headers: JSON_HEADERS });
    if (fault === 'cut_off') return new Response(brokenBody(), { headers: JSON_HEADERS });
    if (fault === 'half_json') return new Response('{"type":', { headers: JSON_HEADERS });
    if (fault === 'html') return new Response('<html></html>', { headers: { 'content-type': 'text/html' } });
    if (fault === 'html_413') return new Response('<html></html>', { status: 413 });
    if (fault === 'reset') throw new TypeError('fetch failed');
    if (fault === 'bug') return new Response(null, { headers: { [BUG_HEADER]: 'true' } });
    return typeof fault === 'number' ? toResponse(error(fault, 'injected')) : response!;
  }

  async #respond(request: Request): Promise<Response> {
    const { kind, url, init } = request;
    const token = this.tokens.get(request.credential);
    const valid = token ? this.now() < token.expiresAt : request.credential === ENVIRONMENT_KEY;
    if (valid && ['get', 'list', 'send', 'stream'].includes(kind)) {
      const response = await this.session.fetch(url, init);
      request.stream = this.session.connectionOf.get(response);
      return response;
    }

    await wait(this.latency / 2, init.signal!);
    let response: Response;
    if (!valid) {
      response = toResponse(refusal(401));
    } else if (kind.startsWith('memory')) {
      response = toResponse(token ? await this.#handleMemory(request) : refusal(403));
    } else if (kind.startsWith('skill')) {
      response = skillResponse(request);
    } else {
      const reply = this.#handleWork(request, token);
      request.body = reply.body;
      response = toResponse(reply);
    }
    const blocks = kind === 'poll' && !request.body && url.searchParams.has('block_ms');
    await wait(this.latency / 2 + MIN_LATENCY + (blocks ? this.variant.emptyPollMs : 0), init.signal!);
    return response;
  }

  #handleWork(request: Request, token: Token | undefined): Reply {
    const [, , , environment, , id] = request.url.pathname.split('/');
    if (request.kind === 'poll') return token ? refusal(401) : this.#handlePoll(request.client);
    const item = this.items.get(id!);
    if (environment !== ENVIRONMENT || !item) return refusal(404);
    request.delivery = item.delivery;
    if (request.kind === 'ack') return this.#handleAck(item, request.client);
    if (request.kind === 'heartbeat') {
      return this.#handleHeartbeat(item, request.client, request.expected, token);
    }
    this.#handleStop(item, request.sent.force, token);
    return { status: 200, body: workJSON(item) };
  }

  #handlePoll(client: string): Reply {
    for (const item of this.items.values()) {
      if (!item.inQueue || this.now() - (item.polls.at(-1) ?? -Infinity) < REDELIVERY_MS) continue;
      if (item.polls.length === MAX_DELIVERIES) {
        item.inQueue = false;
        continue;
      }
      if (this.variant.pollClaims && item.state !== 'queued') continue;
      item.polls.push(this.now());
      if (this.variant.pollClaims) {
        Object.assign(item, { state: 'active', inQueue: false, claimedByPoll: true });
        Object.assign(item, { ackedAt: this.now(), holder: client });
      }
      return { status: 200, body: { ...workJSON(item), secret: this.#issueSecret(item) } };
    }
    return { status: 200, body: null };
  }

  #issueSecret(item: Item): unknown {
    const token = `token_${this.tokens.size}`;
    this.tokens.set(token, { delivery: item.delivery, expiresAt: this.now() + TOKEN_LIFE });
    return this.variant.issuesTokens ? this.#secret(token) : null;
  }

  #handleAck(item: Item, client: string): Reply {
    if (item.claimedByPoll && item.state === 'active' && item.lastHeartbeat === undefined) {
      return { status: 200, body: workJSON(item) };
    }
    if (item.state !== 'queued' || !item.inQueue) return refusal(409);
    Object.assign(item, { state: 'starting', inQueue: false, ackedAt: this.now(), holder: client });
    return { status: 200, body: workJSON(item) };
  }

  #handleHeartbeat(item: Item, client: string, expected: string | null, token: Token | undefined): Reply {
    if (item.state !== 'stopping' && item.state !== 'stopped') {
      if (!this.#acceptsHeartbeat(item, expected, token)) {
        const current = this.#leaseJSON(item, false);
        return refusal(412, { error_code: 'heartbeat_precondition_failed', current_state: current });
      }
      if (item.state === 'queued') item.ackedAt = this.now();
      item.state = 'active';
      item.holder = client;
      if (this.variant.stopsBeforeTokenExpiry && token && token.expiresAt - this.now() < 300_000) {
        item.state = 'stopping';
      } else {
        item.lastHeartbeat = this.now();
      }
    }
    const lease = this.#leaseJSON(item, item.state === 'active');
    lease['last_heartbeat'] ??= '';
    return { status: 200, body: { ...lease, type: 'work_heartbeat' } };
  }

  #acceptsHeartbeat(item: Item, expected: string | null, token: Token | undefined): boolean {
    if (this.#isRejectedAsEarlier(item, token)) return false;
    if (expected === null || (item.claimedByPoll && token)) return true;
    if (expected === 'NO_HEARTBEAT') return item.lastHeartbeat === undefined;
    const since = timestamp(item.ackedAt);
    const latest = timestamp(item.leaseStart);
    if (expected === latest) return true;
    if (!this.variant.acceptsEarlierHeartbeat || !since || !latest) return false;
    return parseTime(since) <= parseTime(expected) && parseTime(expected) < parseTime(latest);
  }

  #handleStop(item: Item, force: boolean, token: Token | undefined): void {
    if (item.state === 'stopped' || this.#isRejectedAsEarlier(item, token)) return;
    if (force) this.#stop(item);
    else item.state = 'stopping';
  }

  #isRejectedAsEarlier(item: Item, token: Token | undefined): boolean {
    return this.variant.rejectsEarlierTokens && !!token && token.delivery < item.delivery;
  }

  #stop(item: Item): void {
    item.state = 'stopped';
    const unfinished = this.sessionWaitsForResult || this.session.status() === 'running';
    if (this.variant.requeuesUnfinished && unfinished && item.delivery < 9) this.#requeue(item);
  }

  #requeue(item: Item): void {
    this.items.set(item.id, new Item(item.id, item.data, item.delivery + 1));
  }

  #leaseJSON(item: Item, extended: boolean): Event {
    return {
      lease_extended: extended,
      state: item.state,
      last_heartbeat: timestamp(item.lastHeartbeat),
      ttl_seconds: this.variant.ttlSeconds,
    };
  }

  async #handleMemory({ url, init, sent }: Request): Promise<Reply> {
    const { memories } = this.#memoryApi;
    const [, , , store = '', , id] = url.pathname.split('/').map(decodeURIComponent);
    const params = { ...Object.fromEntries(url.searchParams), ...sent, memory_store_id: store };
    try {
      if (!id && init.method === 'GET') {
        const data = [];
        for await (const memory of memories.list(store, params)) data.push(memory);
        return { status: 200, body: { data, next_page: null } };
      }
      if (!id) return { status: 200, body: await memories.create(store, params) };
      const method = ({ GET: 'retrieve', POST: 'update', DELETE: 'delete' } as const)[init.method as 'GET'];
      return { status: 200, body: await memories[method](id, params) };
    } catch (e) {
      if (e instanceof APIError) return refusal(e.status);
      throw e;
    }
  }
}

/** Marks the response to a request with a `bug` fault, for middleware that throws in its place. */
export const BUG_HEADER = 'x-bug';
const JSON_HEADERS = { 'content-type': 'application/json' };

export function ifEnabled(action: () => void): boolean {
  try {
    action();
    return true;
  } catch (e) {
    if (e instanceof Disabled) return false;
    throw e;
  }
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const timer = ms < Infinity ? setTimeout(resolve, ms) : undefined;
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });
}

function endlessBody(signal: AbortSignal): ReadableStream {
  return new ReadableStream({
    start: (controller) => signal.addEventListener('abort', () => controller.error(signal.reason)),
  });
}

function brokenBody(): ReadableStream {
  return new ReadableStream({ pull: (controller) => controller.error(new TypeError('terminated')) });
}

function kindOf(method: string | undefined, url: URL): string {
  const [, , resource, ...rest] = url.pathname.split('/');
  const last = rest.at(-1)!;
  if (resource === 'environments') return last;
  if (resource === 'skills') return last === 'content' ? 'skill_content' : 'skill';
  if (resource === 'memory_stores') return method === 'GET' ? 'memory_read' : 'memory_write';
  if (last === 'events') return method === 'GET' ? 'list' : 'send';
  return last === SESSION ? 'get' : last;
}

/** With microseconds, or with no fraction for a whole second. */
export function timestamp(at: number | undefined): string | null {
  if (at === undefined) return null;
  const micros = Math.round(at * 1000);
  const fraction = micros - Math.floor(micros / 1e6) * 1e6;
  const seconds = new Date(EPOCH + (micros - fraction) / 1000).toISOString().slice(0, 19);
  return fraction ? `${seconds}.${String(fraction).padStart(6, '0')}Z` : `${seconds}Z`;
}

export function parseTime(stamped: string): number {
  const [seconds, fraction = ''] = stamped.slice(0, -1).split('.');
  return Date.parse(`${seconds}Z`) - EPOCH + Number(fraction) / 1000;
}

export function encoded(payload: unknown): string {
  return Buffer.from(JSON.stringify(payload)).toString('base64url');
}

export function secretOf(token: string): string {
  return encoded({ version: 1, sessions_token: token });
}

function workJSON(item: Item): Event {
  const { id, state, data } = item;
  return { id, type: 'work', environment_id: ENVIRONMENT, state, data, created_at: timestamp(-1_000) };
}

function refusal(status: number, details?: unknown): Reply {
  const body = { type: 'error', error: { type: `error_${status}`, message: 'refused', details } };
  return { status, body, headers: { 'x-should-retry': 'false' } };
}

function toResponse({ body, ...init }: Reply): Response {
  return Response.json(body, init);
}

export function skill(id: string, version = 'latest') {
  return { type: 'custom', skill_id: id, version };
}

function skillResponse(request: Request): Response {
  const id = request.url.pathname.split('/')[3];
  if (request.kind === 'skill') return Response.json({ id: 'version_1', name: id, skill_id: id });
  return new Response(execFileSync('tar', ['-cf', '-', '-C', __dirname, path.basename(__filename)]));
}
