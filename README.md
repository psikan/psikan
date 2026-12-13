# psikan

Israeli case law search for developers and AI agents. [Psikan (פסיקן)](https://psikan.com) searches Israeli court rulings (Supreme Court, district, magistrate, labour, family and more) by the legal rule a court would state, and returns each ruling with its page, so you can read it and cite it.

This repository holds:

- **`psikan` on npm**: a typed JavaScript/TypeScript client and a command-line tool for the [Psikan REST API](https://psikan.com/developers/api). No runtime dependencies.
- **[`skills/psikan-legal-research`](skills/psikan-legal-research/SKILL.md)**: an agent skill for finding and verifying Israeli case law with the Psikan MCP server.

Docs: [Psikan API reference](https://psikan.com/developers/api) · [Psikan MCP server](https://psikan.com/developers/mcp) (`https://psikan.com/v1/mcp`) · [OpenAPI](https://psikan.com/openapi.json) · [Developers](https://psikan.com/developers)

Agent plugin: [`plugin.json`](plugin.json) and [`mcp.json`](mcp.json) ([Agent Plugins 1.0](https://agent-plugins.org/specification)) bundle the MCP server and the skill in [`skills/`](skills).

## Try it in ten seconds (no key, no account)

```bash
npx psikan similar "עובדת שפוטרה בזמן הריון בלי היתר ממשרד העבודה" --court labour
npx psikan sandbox "רשות מקומית אחראית בנזיקין למפגע בדרך"
```

`similar` is the free tier: the rulings closest to a case you describe in Hebrew (15 to 2,000 characters, no names). `sandbox` answers in the full search's exact shape with sample rows, so you can build against it before you make a key.

## Install

```bash
npm install psikan
```

Node 18 or newer (or any runtime with `fetch`).

## The full search

The full search finds rulings for a legal proposition and needs a personal API key. Make one at [psikan.com/account#key](https://psikan.com/account#key); each search counts once against the account's monthly quota.

```ts
import { Psikan } from "psikan";

const psikan = new Psikan({ apiKey: process.env.PSIKAN_KEY });

const answer = await psikan.search("רשות מקומית אחראית בנזיקין למפגע בדרך שלא תוקן", {
  courtLevel: "supreme",
  topK: 5,
  idempotencyKey: crypto.randomUUID(), // a retry with the same key and text does not count again
});

for (const r of answer.results) {
  console.log(r.case_desc ?? r.docket, r.title, r.date, psikan.url(r.page));
}
```

Write the query as the rule a court would state, in Hebrew, one idea per query. The answer lists rulings with their docket, title, date, court, outcome and summary, and the path of each ruling's page on psikan.com.

### Long searches: async

```ts
const job = await psikan.startSearch("...", { topK: 20 }); // 202 Accepted, runs on the server
const answer = await psikan.waitForJob(job.id);            // polls GET /v1/search/jobs/{id}
```

### Errors and limits

Failures throw `PsikanError` with `status`, `code`, `detail` and `retryAfter` (seconds, from `Retry-After`). `psikan.lastRateLimit` holds the allowance from the last answer's `RateLimit-*` headers.

| Status | Meaning |
| --- | --- |
| 401 | no key, or the key is wrong |
| 402 / 429 | the quota or the rate limit is used up; wait `retryAfter` |
| 409 | `idempotency_in_progress`: the same key is still running |
| 422 | the request is invalid, or `idempotency_key_reused` with another body |

### Free and sandbox calls in code

```ts
const free = await new Psikan().similar("תיאור המקרה בעברית", { courtLevel: "family" });
const sample = await new Psikan().sandbox("רשות מקומית אחראית בנזיקין");
```

## CLI

```text
psikan similar <description>      free, no key
psikan search <proposition>       the full search (--key or $PSIKAN_KEY)
psikan sandbox <proposition>      sample rows in the real shape, no key
psikan job <job_id> [--wait]      collect a search started with --async
psikan mcp                        how to connect the MCP server

--court <level>  --top <n>  --async  --idempotency-key <k>  --json  --base-url <url>
```

## For AI assistants: the MCP server

Claude, ChatGPT, Codex and other MCP clients can search and read rulings directly with `https://psikan.com/v1/mcp` (Streamable HTTP, sign in with a Psikan account, no key):

```bash
claude mcp add --transport http psikan https://psikan.com/v1/mcp
codex mcp add psikan --url https://psikan.com/v1/mcp
```

Its tools (`search`, `lookup`, `ruling`, `find_in_ruling`, `verify_quote` and more) are documented at [psikan.com/developers/mcp](https://psikan.com/developers/mcp). The skill in [`skills/psikan-legal-research`](skills/psikan-legal-research/SKILL.md) teaches an agent the research method: search per rule, read every candidate in its own text, and quote only what the ruling says.

## Citing

Cite the rulings themselves, not Psikan. Check every quote against the ruling's text before relying on it. Nothing here is legal advice.

## License

The code and the skill in this repository are MIT licensed. The rulings and the Psikan service are governed by [psikan.com's terms](https://psikan.com/terms).
