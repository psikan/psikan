// Psikan (פסיקן) SDK: Israeli case law search over the public REST API (https://psikan.com/developers/api).
// No runtime dependencies: Node 18+ (or any runtime with fetch).

export const DEFAULT_BASE_URL = "https://psikan.com";
/** The sandbox's public test key: sample rows in the real shape, no account, no cost. */
export const SANDBOX_KEY = "sck_test_sandbox";

export type CourtLevel =
  | "all" | "supreme" | "district" | "magistrate" | "labour" | "family" | "juvenile" | "traffic" | "small-claims"
  | "local-affairs" | "rabbinical" | "other" | "magistrate-all";

/** One ruling in an answer. Fields beyond these may appear: the API only adds fields within /v1. */
export interface Ruling {
  doc_id: string;
  docket?: string;
  case_desc?: string;
  title?: string;
  type?: string;
  date?: string;
  court_level?: string;
  court?: string;
  area?: string;
  outcome?: string;
  summary?: string;
  /** The ruling's page on psikan.com, as a path. Cite the ruling, not Psikan. */
  page?: string | null;
  case_page?: string | null;
  sandbox?: boolean;
  [field: string]: unknown;
}

export interface SearchAnswer {
  results: Ruling[];
  notice?: string | null;
  quota?: Record<string, unknown>;
  sandbox?: boolean;
  [field: string]: unknown;
}

export interface SimilarAnswer {
  results: Ruling[];
  court_level?: string;
  preview?: Record<string, unknown>;
  [field: string]: unknown;
}

export interface SearchOptions {
  topK?: number;
  courtLevel?: CourtLevel;
  /** Other filters of the full search, as the API names them. */
  filters?: Record<string, unknown>;
  explain?: boolean;
  groupBy?: "case";
  voice?: boolean;
  verify?: boolean;
  excludeDocIds?: string[];
  /** Makes a retry safe: the same key and body within 24 hours replay the stored answer without counting again. */
  idempotencyKey?: string;
}

export interface Job {
  id: string;
  status: "running" | "succeeded" | "failed";
  status_url: string;
  created_at?: string;
  result?: SearchAnswer;
  error?: { status: number; detail?: unknown };
}

/** The allowance the API reports in its RateLimit headers (IETF draft), when it sends them. */
export interface RateLimit {
  limit?: number;
  remaining?: number;
  resetSeconds?: number;
  policy?: string;
}

export class PsikanError extends Error {
  readonly status: number;
  readonly code: string | null;
  readonly detail: unknown;
  readonly retryAfter: number | null;
  readonly rateLimit: RateLimit | null;

  constructor(status: number, detail: unknown, retryAfter: number | null, rateLimit: RateLimit | null) {
    const d = detail as { message?: string; code?: string } | string | undefined;
    const message = typeof d === "string" ? d : d?.message ?? (Array.isArray(detail) ? "invalid request" : `HTTP ${status}`);
    super(`Psikan API ${status}: ${message}`);
    this.name = "PsikanError";
    this.status = status;
    this.code = typeof d === "object" && d && typeof d.code === "string" ? d.code : null;
    this.detail = detail;
    this.retryAfter = retryAfter;
    this.rateLimit = rateLimit;
  }
}

export interface ClientOptions {
  /** A personal API key from https://psikan.com/account#key, or SANDBOX_KEY. Not needed for similar() or sandbox(). */
  apiKey?: string;
  baseUrl?: string;
  fetch?: typeof fetch;
  userAgent?: string;
}

function rateLimitOf(headers: Headers): RateLimit | null {
  const num = (name: string) => {
    const v = headers.get(name);
    return v === null || v === "" || Number.isNaN(Number(v)) ? undefined : Number(v);
  };
  const out: RateLimit = {
    limit: num("ratelimit-limit"), remaining: num("ratelimit-remaining"), resetSeconds: num("ratelimit-reset"),
    policy: headers.get("ratelimit-policy") ?? undefined,
  };
  return Object.values(out).some((v) => v !== undefined) ? out : null;
}

export class Psikan {
  readonly baseUrl: string;
  private readonly apiKey?: string;
  private readonly fetchImpl: typeof fetch;
  private readonly userAgent: string;
  /** The allowance reported by the last answer that carried RateLimit headers. */
  lastRateLimit: RateLimit | null = null;

  constructor(options: ClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.apiKey = options.apiKey;
    this.fetchImpl = options.fetch ?? globalThis.fetch;
    this.userAgent = options.userAgent ?? "psikan-js";
    if (typeof this.fetchImpl !== "function") throw new Error("no fetch: use Node 18+ or pass options.fetch");
  }

  private async request<T>(method: string, path: string, init: { body?: unknown; headers?: Record<string, string>; auth?: boolean } = {}):
    Promise<{ status: number; data: T; headers: Headers }> {
    const headers: Record<string, string> = { Accept: "application/json", "User-Agent": this.userAgent, ...init.headers };
    if (init.body !== undefined) headers["Content-Type"] = "application/json";
    if (init.auth) {
      if (!this.apiKey) throw new Error("this call needs an API key (https://psikan.com/account#key), or SANDBOX_KEY to try it");
      headers.Authorization = `Bearer ${this.apiKey}`;
    }
    const res = await this.fetchImpl(this.baseUrl + path, {
      method, headers, body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const rate = rateLimitOf(res.headers);
    if (rate) this.lastRateLimit = rate;
    const text = await res.text();
    let data: unknown = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!res.ok) {
      const retry = res.headers.get("retry-after");
      throw new PsikanError(res.status, (data as { detail?: unknown } | null)?.detail ?? data,
        retry !== null && !Number.isNaN(Number(retry)) ? Number(retry) : null, rate);
    }
    return { status: res.status, data: data as T, headers: res.headers };
  }

  private searchBody(text: string, o: SearchOptions): Record<string, unknown> {
    const filters = { ...(o.filters ?? {}), ...(o.courtLevel ? { court_level: o.courtLevel } : {}) };
    const body: Record<string, unknown> = { text };
    if (o.topK !== undefined) body.top_k = o.topK;
    if (Object.keys(filters).length) body.filters = filters;
    if (o.explain !== undefined) body.explain = o.explain;
    if (o.groupBy) body.group_by = o.groupBy;
    if (o.voice !== undefined) body.voice = o.voice;
    if (o.verify !== undefined) body.verify = o.verify;
    if (o.excludeDocIds?.length) body.exclude_doc_ids = o.excludeDocIds;
    return body;
  }

  /** The free tier, no key: the rulings closest to a case described in Hebrew (15-2,000 characters, no names). */
  async similar(description: string, options: { courtLevel?: CourtLevel } = {}): Promise<SimilarAnswer> {
    const params = new URLSearchParams({ q: description });
    if (options.courtLevel) params.set("court_level", options.courtLevel);
    return (await this.request<SimilarAnswer>("GET", `/v1/public/similar?${params}`)).data;
  }

  /** The full search (a personal API key): one search from the account's monthly quota. */
  async search(text: string, options: SearchOptions = {}): Promise<SearchAnswer> {
    const headers: Record<string, string> = {};
    if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;
    return (await this.request<SearchAnswer>("POST", "/v1/search", { body: this.searchBody(text, options), headers, auth: true })).data;
  }

  /** Starts a search that runs on the server (Prefer: respond-async); collect it with job() or waitForJob(). */
  async startSearch(text: string, options: SearchOptions = {}): Promise<Job> {
    const headers: Record<string, string> = { Prefer: "respond-async" };
    if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;
    return (await this.request<Job>("POST", "/v1/search", { body: this.searchBody(text, options), headers, auth: true })).data;
  }

  /** An async search's state: running, succeeded with result, or failed with error. */
  async job(id: string): Promise<Job> {
    return (await this.request<Job>("GET", `/v1/search/jobs/${encodeURIComponent(id)}`, { auth: true })).data;
  }

  /** Polls a job until it ends; resolves with the answer, rejects with a PsikanError for a failed job. */
  async waitForJob(id: string, options: { intervalMs?: number; timeoutMs?: number } = {}): Promise<SearchAnswer> {
    const interval = options.intervalMs ?? 3000;
    const deadline = Date.now() + (options.timeoutMs ?? 5 * 60_000);
    for (;;) {
      const job = await this.job(id);
      if (job.status === "succeeded" && job.result) return job.result;
      if (job.status === "failed") throw new PsikanError(job.error?.status ?? 500, job.error?.detail ?? job.error, null, null);
      if (Date.now() + interval > deadline) throw new Error(`job ${id} still running after the timeout`);
      await new Promise((r) => setTimeout(r, interval));
    }
  }

  /** The sandbox: the search's request and answer shape with sample rows. No key, no account, no cost. */
  async sandbox(text: string, options: SearchOptions = {}): Promise<SearchAnswer> {
    return (await this.request<SearchAnswer>("POST", "/v1/sandbox/search", { body: this.searchBody(text, options) })).data;
  }

  /** A path from an answer (page, case_page) as a full URL. */
  url(path: string | null | undefined): string | null {
    return path ? this.baseUrl + path : null;
  }
}

/** The MCP server for AI assistants (OAuth with a Psikan account; no key). */
export const MCP_SERVER_URL = "https://psikan.com/v1/mcp";
