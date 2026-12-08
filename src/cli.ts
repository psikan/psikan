#!/usr/bin/env node
// psikan: Israeli case law from the terminal (https://psikan.com/developers/api).
import { MCP_SERVER_URL, Psikan, PsikanError, SANDBOX_KEY, type Ruling, type SearchOptions } from "./index.js";

const VERSION = "0.1.0";

const HELP = `psikan ${VERSION} - Israeli case law search (Psikan, פסיקן)

Usage:
  psikan similar <description>      free, no key: rulings closest to a case described in Hebrew
  psikan search <proposition>       the full search (a personal API key; one search from the quota)
  psikan sandbox <proposition>      the search's shape with sample rows: free, no key
  psikan job <job_id> [--wait]      collect a search started with --async
  psikan mcp                        how to connect the MCP server to Claude, Codex or ChatGPT

Options:
  --key <key>              API key (default: $PSIKAN_KEY). Make one at https://psikan.com/account#key
  --court <level>          supreme, district, magistrate, labour, family, ..., all
  --top <n>                how many rulings (search: up to 50)
  --async                  search: start on the server and print the job (collect with "psikan job")
  --idempotency-key <k>    search: a retry with the same key and text does not count again
  --json                   print the API's JSON answer
  --base-url <url>         default https://psikan.com
  -h, --help               this help
  -v, --version            the version

Examples:
  psikan similar "עובדת שפוטרה בהריון בלי היתר ממשרד העבודה" --court labour
  psikan sandbox "רשות מקומית אחראית בנזיקין למפגע בדרך"
  PSIKAN_KEY=sck_... psikan search "רשות מקומית אחראית בנזיקין למפגע בדרך" --court supreme --top 5

Docs: https://psikan.com/developers/api · Cite the rulings, not Psikan. Nothing here is legal advice.`;

interface Args { cmd: string; text: string; flags: Record<string, string | boolean> }

const VALUED = new Set(["key", "court", "top", "idempotency-key", "base-url"]);

export function parse(argv: string[]): Args {
  const flags: Record<string, string | boolean> = {};
  const words: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-h") flags.help = true;
    else if (a === "-v") flags.version = true;
    else if (a.startsWith("--")) {
      const [name, inline] = a.slice(2).split(/=(.*)/s, 2);
      if (VALUED.has(name)) {
        const value = inline ?? argv[++i];
        if (value === undefined) throw new Error(`--${name} needs a value`);
        flags[name] = value;
      } else flags[name] = true;
    } else words.push(a);
  }
  return { cmd: words[0] ?? "", text: words.slice(1).join(" ").trim(), flags };
}

function line(r: Ruling, client: Psikan): string {
  const head = [r.case_desc ?? r.docket, r.title, r.date, r.court].filter(Boolean).join(" · ");
  const parts = [head];
  if (r.outcome) parts.push(`  ${r.outcome}`);
  if (r.summary) parts.push(`  ${String(r.summary).replace(/\s+/g, " ").slice(0, 300)}`);
  const url = client.url(r.page ?? null);
  if (url) parts.push(`  ${url}`);
  if (r.sandbox) parts.push("  (sandbox sample, not a real ruling)");
  return parts.join("\n");
}

function print(answer: { results?: Ruling[]; notice?: string | null }, client: Psikan, json: boolean): void {
  if (json) {
    console.log(JSON.stringify(answer, null, 2));
    return;
  }
  const rows = answer.results ?? [];
  if (answer.notice) console.log(answer.notice + "\n");
  if (!rows.length) console.log("No rulings found.");
  rows.forEach((r, i) => console.log(`${i + 1}. ${line(r, client)}\n`));
}

export async function main(argv: string[], env: Record<string, string | undefined> = process.env): Promise<number> {
  let args: Args;
  try {
    args = parse(argv);
  } catch (e) {
    console.error((e as Error).message);
    return 2;
  }
  const { cmd, text, flags } = args;
  if (flags.version) { console.log(VERSION); return 0; }
  if (flags.help || !cmd || cmd === "help") { console.log(HELP); return cmd || flags.help ? 0 : 2; }
  const json = flags.json === true;
  const key = (flags.key as string | undefined) ?? env.PSIKAN_KEY;
  const client = new Psikan({ apiKey: cmd === "sandbox" ? SANDBOX_KEY : key, baseUrl: flags["base-url"] as string | undefined,
    userAgent: `psikan-cli/${VERSION}` });
  const options: SearchOptions = {
    courtLevel: flags.court as SearchOptions["courtLevel"],
    topK: flags.top !== undefined ? Number(flags.top) : undefined,
    idempotencyKey: flags["idempotency-key"] as string | undefined,
  };
  try {
    switch (cmd) {
      case "similar":
        if (!text) throw new Error("psikan similar <description in Hebrew>");
        print(await client.similar(text, { courtLevel: options.courtLevel }), client, json);
        return 0;
      case "search":
      case "sandbox": {
        if (!text) throw new Error(`psikan ${cmd} <legal proposition in Hebrew>`);
        if (cmd === "search" && !key) throw new Error("no API key: pass --key or set PSIKAN_KEY (https://psikan.com/account#key). To try without one: psikan sandbox");
        if (flags.async) {
          const job = await client.startSearch(text, options);
          console.log(json ? JSON.stringify(job, null, 2) : `started ${job.id}\ncollect: psikan job ${job.id} --wait`);
          return 0;
        }
        print(cmd === "sandbox" ? await client.sandbox(text, options) : await client.search(text, options), client, json);
        return 0;
      }
      case "job": {
        if (!text) throw new Error("psikan job <job_id> [--wait]");
        if (!key) throw new Error("no API key: pass --key or set PSIKAN_KEY");
        if (flags.wait) print(await client.waitForJob(text), client, json);
        else console.log(JSON.stringify(await client.job(text), null, 2));
        return 0;
      }
      case "mcp":
        console.log(`Psikan MCP server: ${MCP_SERVER_URL} (Streamable HTTP, OAuth with a Psikan account)

Claude Code:  claude mcp add --transport http psikan ${MCP_SERVER_URL}
Codex:        codex mcp add psikan --url ${MCP_SERVER_URL}
Claude:       Customize > Connectors > Add custom connector, paste the URL
ChatGPT:      chatgpt.com/plugins > Add custom MCP server, public endpoint, paste the URL

Docs: https://psikan.com/developers/mcp`);
        return 0;
      default:
        console.error(`unknown command: ${cmd}\n\n${HELP}`);
        return 2;
    }
  } catch (e) {
    if (e instanceof PsikanError) {
      console.error(e.message + (e.code ? ` (${e.code})` : "") + (e.retryAfter !== null ? `; retry after ${e.retryAfter}s` : ""));
      return 1;
    }
    console.error((e as Error).message);
    return 1;
  }
}

const invoked = process.argv[1] ?? "";
if (/(?:^|[\\/])(?:psikan|cli\.js)$/.test(invoked)) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
}
