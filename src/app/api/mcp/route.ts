import { after } from "next/server";
import { ensureCatalog } from "@/lib/catalog-server";
import { fetchHolidayFeed } from "@/lib/holiday-feed";
import { clientIp } from "@/lib/http";
import { allow } from "@/lib/rate-limit";
import { del, get, options, post, type Deps } from "@/lib/mcp/http";
import { REGISTRY } from "@/lib/mcp/server";
import { recordMcp } from "@/lib/mcp/usage";

export const dynamic = "force-dynamic";

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3100").replace(/\/$/, "");

/**
 * The Pocketways MCP server (Model Context Protocol, "Streamable HTTP"). One public, read-only, stateless endpoint that any
 * MCP client can use: Claude, ChatGPT, Cursor, VS Code, Windsurf, Zed, Gemini CLI, Cline and the rest. Clients that only
 * speak stdio use the bridge in `mcp/` (see /mcp for the setup page).
 */
const deps: Deps = {
  registry: REGISTRY,
  ctx: { site: SITE, now: () => new Date(), holidays: fetchHolidayFeed },
  ready: async () => { await ensureCatalog(); },
  allow: (req) => allow("mcp", clientIp(req), 600, 3600),
  record: (events) => after(() => recordMcp(events)),
};

export const POST = (req: Request) => post(req, deps);
export const GET = (req: Request) => get(req, SITE);
export const DELETE = () => del();
export const OPTIONS = () => options();
