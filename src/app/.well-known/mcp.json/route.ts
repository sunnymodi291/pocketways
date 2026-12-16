import { PROTOCOL_VERSIONS } from "@/lib/mcp/protocol";
import { REGISTRY } from "@/lib/mcp/server";

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3100").replace(/\/$/, "");

/** A machine-readable description of the MCP server, so tools and directories can find and set it up without a person. */
export function GET() {
  return Response.json(
    {
      name: REGISTRY.info.name,
      title: REGISTRY.info.title,
      version: REGISTRY.info.version,
      description: "Budget trip planning for India: find places that fit a budget, cost a trip line by line, compare places, build itineraries, plan long weekends, multi-city routes and group meet-ups.",
      documentation: `${SITE}/mcp`,
      transports: [{ type: "streamable-http", url: `${SITE}/api/mcp`, protocolVersions: PROTOCOL_VERSIONS, authentication: "none" }],
      capabilities: { tools: REGISTRY.tools.map((t) => t.name), resources: true, prompts: REGISTRY.prompts.map((p) => p.name), completions: true },
      bridge: { type: "stdio", command: "npx", args: ["-y", "mcp-remote", `${SITE}/api/mcp`] },
      limits: { requestsPerHourPerAddress: 600, maxRequestBytes: 65536 },
    },
    { headers: { "Cache-Control": "public, max-age=300, s-maxage=3600", "Access-Control-Allow-Origin": "*" } },
  );
}
