import { test } from "node:test";
import assert from "node:assert/strict";
import { Psikan, PsikanError, SANDBOX_KEY } from "../dist/index.js";
import { main, parse } from "../dist/cli.js";

function mock(handler) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, init });
    const { status = 200, body = {}, headers = {} } = handler(url, init, calls.length);
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
  };
  return { fetch, calls };
}

const ROW = { doc_id: "d1", docket: "ע\"א 1/20", title: "פלוני נ' אלמוני", date: "2021-01-01", page: "/rulings/d1" };

test("similar is a keyless GET with the court filter", async () => {
  const m = mock(() => ({ body: { results: [ROW] } }));
  const c = new Psikan({ fetch: m.fetch });
  const out = await c.similar("עובדת שפוטרה בהריון", { courtLevel: "labour" });
  const url = new URL(m.calls[0].url);
  assert.equal(url.pathname, "/v1/public/similar");
  assert.equal(url.searchParams.get("court_level"), "labour");
  assert.equal(m.calls[0].init.headers.Authorization, undefined);
  assert.equal(out.results[0].doc_id, "d1");
  assert.equal(c.url(out.results[0].page), "https://psikan.com/rulings/d1");
});

test("search sends the key, the body and the Idempotency-Key", async () => {
  const m = mock(() => ({ body: { results: [ROW] }, headers: { "ratelimit-remaining": "41", "ratelimit-limit": "50" } }));
  const c = new Psikan({ apiKey: "sck_x", fetch: m.fetch });
  await c.search("רשות מקומית אחראית", { topK: 5, courtLevel: "supreme", idempotencyKey: "k-1" });
  const { init } = m.calls[0];
  assert.equal(init.method, "POST");
  assert.equal(init.headers.Authorization, "Bearer sck_x");
  assert.equal(init.headers["Idempotency-Key"], "k-1");
  assert.deepEqual(JSON.parse(init.body), { text: "רשות מקומית אחראית", top_k: 5, filters: { court_level: "supreme" } });
  assert.deepEqual(c.lastRateLimit, { limit: 50, remaining: 41, resetSeconds: undefined, policy: undefined });
});

test("search without a key refuses before calling", async () => {
  const m = mock(() => ({}));
  await assert.rejects(new Psikan({ fetch: m.fetch }).search("x"), /needs an API key/);
  assert.equal(m.calls.length, 0);
});

test("errors carry status, code and Retry-After", async () => {
  const m = mock(() => ({ status: 429, body: { detail: { code: "too_many_jobs", message: "slow down" } }, headers: { "retry-after": "30" } }));
  const err = await new Psikan({ apiKey: "k", fetch: m.fetch }).search("x").catch((e) => e);
  assert.ok(err instanceof PsikanError);
  assert.equal(err.status, 429);
  assert.equal(err.code, "too_many_jobs");
  assert.equal(err.retryAfter, 30);
});

test("startSearch asks for async and waitForJob polls to the result", async () => {
  const m = mock((url, init, n) => {
    if (init.method === "POST") return { status: 202, body: { id: "job_1", status: "running", status_url: "/v1/search/jobs/job_1" } };
    return n < 3 ? { body: { id: "job_1", status: "running" } } : { body: { id: "job_1", status: "succeeded", result: { results: [ROW] } } };
  });
  const c = new Psikan({ apiKey: "k", fetch: m.fetch });
  const job = await c.startSearch("x");
  assert.equal(m.calls[0].init.headers.Prefer, "respond-async");
  const answer = await c.waitForJob(job.id, { intervalMs: 1 });
  assert.equal(answer.results[0].doc_id, "d1");
  assert.ok(m.calls[1].url.endsWith("/v1/search/jobs/job_1"));
});

test("a failed job rejects with its status", async () => {
  const m = mock(() => ({ body: { id: "job_2", status: "failed", error: { status: 503, detail: "interrupted" } } }));
  await assert.rejects(new Psikan({ apiKey: "k", fetch: m.fetch }).waitForJob("job_2"), (e) => e instanceof PsikanError && e.status === 503);
});

test("sandbox needs no key", async () => {
  const m = mock(() => ({ body: { results: [{ ...ROW, sandbox: true }], sandbox: true } }));
  const out = await new Psikan({ fetch: m.fetch }).sandbox("x");
  assert.ok(m.calls[0].url.endsWith("/v1/sandbox/search"));
  assert.equal(m.calls[0].init.headers.Authorization, undefined);
  assert.equal(out.sandbox, true);
  assert.equal(SANDBOX_KEY, "sck_test_sandbox");
});

test("cli parses flags and values", () => {
  const a = parse(["search", "רשות", "מקומית", "--court", "supreme", "--top=5", "--json"]);
  assert.equal(a.cmd, "search");
  assert.equal(a.text, "רשות מקומית");
  assert.deepEqual(a.flags, { court: "supreme", top: "5", json: true });
  assert.throws(() => parse(["search", "--key"]), /needs a value/);
});

test("cli search without a key fails with a pointer to the sandbox", async () => {
  const errors = [];
  const orig = console.error;
  console.error = (s) => errors.push(s);
  try {
    assert.equal(await main(["search", "x"], {}), 1);
  } finally { console.error = orig; }
  assert.match(errors.join("\n"), /psikan sandbox/);
});

test("cli help and version", async () => {
  const out = [];
  const orig = console.log;
  console.log = (s) => out.push(s);
  try {
    assert.equal(await main(["--version"], {}), 0);
    assert.equal(await main(["--help"], {}), 0);
  } finally { console.log = orig; }
  assert.equal(out[0], "0.1.0");
  assert.match(out[1], /psikan similar/);
});
