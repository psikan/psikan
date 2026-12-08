# Agent instructions

This repository is the public client for Psikan (פסיקן), Israeli case law search: the `psikan` npm package (SDK and CLI) and the `psikan-legal-research` agent skill.

## Using Psikan from an agent

- Prefer the MCP server `https://psikan.com/v1/mcp` (OAuth with the user's Psikan account; no key). Tools and parameters: https://psikan.com/developers/mcp
- Over REST, read https://psikan.com/llms.txt and the OpenAPI document https://psikan.com/openapi.json first.
- No key: `GET /v1/public/similar?q=...` (free tier) and `POST /v1/sandbox/search` (sample rows in the real shape). Build and test against the sandbox.
- With a key (`PSIKAN_KEY`, made by the user at https://psikan.com/account#key): `POST /v1/search`. Send an `Idempotency-Key` on every search you may retry; use `Prefer: respond-async` for long searches and poll `GET /v1/search/jobs/{id}`. Honour `Retry-After`.
- Write queries as the rule a court would state, in Hebrew, one idea per query. Read a ruling in its own text before quoting it, and cite the ruling, not Psikan.
- Never ask the user to paste a key into a chat or commit it.

## Working on this repository

- `npm test` builds with `tsc` and runs `node --test`. The client has no runtime dependencies; keep it that way.
- The API only adds fields within `/v1`: keep result types open (`[field: string]: unknown`).
- Tests use a mock `fetch`; they never call psikan.com.
