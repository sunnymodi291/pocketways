import { adminId } from "@/lib/admin";
import { fail, ok } from "@/lib/http";
import { mcpUsage } from "@/lib/mcp/usage";

export const dynamic = "force-dynamic";

/** How the MCP server is used: calls per day and tool, failures and which apps connect. Admins only. */
export async function GET() {
  if (!(await adminId())) return fail(404, "not found");
  try { return ok(await mcpUsage()); } catch (e) { console.error("mcp usage route", e); return fail(500, "server error"); }
}
