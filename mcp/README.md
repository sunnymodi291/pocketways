# Pocketways MCP server

Pocketways exposes its trip engine to AI apps through the [Model Context Protocol](https://modelcontextprotocol.io). The server is part of the website: **`https://pocketways.vercel.app/api/mcp`**. It is public, read-only and needs no account. The setup page for people is `/mcp` on the site, and a machine-readable description is at `/.well-known/mcp.json`.

## Why it works everywhere
- **Streamable HTTP, stateless.** One URL that takes JSON-RPC by `POST`. No session is kept between calls, so it runs the same on serverless hosting and behind any proxy. Answers are plain JSON, or a one-event stream if a client only accepts `text/event-stream`. CORS is open, so browser-based clients work too.
- **Every protocol version in use:** `2025-06-18`, `2025-03-26` and `2024-11-05` (the client's version is negotiated; batches are accepted).
- **Apps that can only run a local program** use the bridge in this folder, published on npm as `pocketways-mcp`: one file, no dependencies, Node 18 or newer. `{"command":"npx","args":["-y","pocketways-mcp"]}` is all the app needs. `npx -y mcp-remote <url>` works as well.

## What it offers
| Kind | Names |
|---|---|
| Tools (all read-only) | `search_trips`, `get_destination`, `estimate_trip_cost`, `compare_destinations`, `build_itinerary`, `plan_multi_city`, `find_long_weekends`, `best_time_to_visit`, `plan_group_meetup`, `packing_list`, `list_catalog` |
| Resources | `pocketways://catalog/origins`, `…/moods`, `…/destinations`, `pocketways://holidays/upcoming`, `pocketways://guide/how-costs-work`, and `pocketways://destination/{id}` (a template, with argument completion) |
| Prompts | `plan_weekend_getaway`, `compare_two_places`, `long_weekend_plan`, `group_trip`, `budget_rescue` |

Tools have input and output schemas, are marked `readOnlyHint`, return a short text answer plus `structuredContent`, and answer a mistake the model can fix (an unknown city, a month that is not a month) as a normal result with `isError`, listing the closest matches, so the assistant corrects itself on the next call. Names forgive spelling and aliases ("Bangalore", "Pondicherry"). Costs come from the same engine as the website (`src/lib/engine.ts`).

## Connect an app
The address is the same everywhere:

| App | How |
|---|---|
| Claude (web, Desktop) | Settings → Connectors → Add custom connector → paste the address |
| Claude Code | `claude mcp add --transport http pocketways https://pocketways.vercel.app/api/mcp` |
| ChatGPT (paid plans only) | Settings → Connectors → Advanced → Developer mode → Create, paste the address, Authentication: None. Free accounts do not get custom connectors |
| Cursor | one-click Add to Cursor button on `/mcp`, or `~/.cursor/mcp.json`: `{"mcpServers":{"pocketways":{"url":"<address>"}}}` |
| VS Code | one-click Add to VS Code button on `/mcp`, or `.vscode/mcp.json`: `{"servers":{"pocketways":{"type":"http","url":"<address>"}}}` |
| Windsurf | `mcp_config.json`: `{"mcpServers":{"pocketways":{"serverUrl":"<address>"}}}` |
| Gemini CLI | `settings.json`: `{"mcpServers":{"pocketways":{"httpUrl":"<address>"}}}` |
| Cline | `{"mcpServers":{"pocketways":{"type":"streamableHttp","url":"<address>"}}}` |
| Anything stdio-only (Zed, older apps) | `{"command":"npx","args":["-y","pocketways-mcp"]}` (or `["-y","mcp-remote","<address>"]`) |

Menus change between app versions; the page at `/mcp` on the site has the same list with copy buttons, sample prompts, a Test the connection button and a troubleshooting section.

If an app only reads a settings file, or your network blocks npm (`ETIMEDOUT` from `npx`), run the bridge file directly: `{"command":"node","args":["C:\\path\\to\\pocketways-mcp.mjs"]}`. If the settings file already has other content, add the `mcpServers` block beside it with a comma instead of replacing the file, then fully quit and reopen the app.

## Test it
```
npx @modelcontextprotocol/inspector      # choose Streamable HTTP, paste the address
```
or without any app:
```
curl -s https://pocketways.vercel.app/api/mcp -H "Content-Type: application/json" -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"search_trips","arguments":{"from":"Mumbai","budget_per_person":15000,"days":4,"month":"December"}}}'
```
Against a local copy: run `npm run dev -- -p 3100` and use `http://localhost:3100/api/mcp`; the bridge takes `--url` or `POCKETWAYS_MCP_URL`, for example `npx -y pocketways-mcp --url http://localhost:3100/api/mcp`.

## Limits and privacy
600 requests an hour per address (a polite 429 after that), request bodies up to 64 KB, at most 20 messages in a batch. The server sees what the assistant sends (cities, budgets, months) and the caller's address, briefly, to apply the limit. It keeps only daily counts of which tool was called, failed calls and which kind of app connected (grouped into a fixed list such as Claude, Cursor or Other), with no address, question or trip details; admins see them under Admin → MCP for AI apps. Prices are estimates from the cost model, not live fares.

## Code
`src/lib/mcp/` (no dependencies): `protocol.ts` (JSON-RPC and the MCP methods), `schema.ts` (input checking with friendly errors), `resolve.ts` (names to ids), `tools.ts`, `server.ts` (resources, prompts, the registry), `http.ts` (the transport), `usage.ts` (the daily counters). `src/app/api/mcp/route.ts` wires it to Next.js. Tests: `tests/mcp.test.ts`. To add a tool, add it to `TOOLS` in `tools.ts`; it appears in `tools/list`, on `/mcp` and in `.well-known/mcp.json` by itself.

## The npm package (for the maintainer)
`pocketways-mcp` 1.0.0 is published on npm (https://www.npmjs.com/package/pocketways-mcp). It is `mcp/package.json`, public, MIT. To publish a new version, from a terminal that is signed in to npm:
```
cd mcp
npm pack --dry-run        # lists exactly what will be published: the .mjs, README.md and package.json
npm publish               # add --otp=123456 if your account uses two-factor codes
```
Raise `version` in `mcp/package.json` before each later publish; npm refuses the same version twice. The bridge only forwards messages to the site, so it rarely needs a new version when tools change.
