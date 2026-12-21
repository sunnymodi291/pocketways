import type { Metadata } from "next";
import Link from "next/link";
import { CodeBlock as Code } from "@/components/code-block";
import { PromptList, TestConnection } from "@/components/mcp-extras";
import { Header } from "@/components/header";
import { Section } from "@/components/legal-page";
import { SectionNav } from "@/components/section-nav";
import { SiteFooter } from "@/components/site-footer";
import { REGISTRY } from "@/lib/mcp/server";

export const metadata: Metadata = {
  title: "Use Pocketways in your AI app (MCP)",
  description: "Connect Claude, ChatGPT, Cursor, VS Code, Windsurf, Gemini CLI and any other MCP app to the Pocketways trip planner: search trips, cost them line by line, plan long weekends and more.",
  alternates: { canonical: "/mcp" },
};

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3100").replace(/\/$/, "");
const URL_ = `${SITE}/api/mcp`;

const TOC = [["what", "What you get"], ["connect", "Connect your app"], ["tools", "Tools"], ["more", "Resources and prompts"], ["try", "Try it and test it"], ["fix", "Troubleshooting"], ["notes", "Good to know"]] as const;


const CURSOR_LINK = `cursor://anysphere.cursor-deeplink/mcp/install?name=pocketways&config=${Buffer.from(JSON.stringify({ url: URL_ })).toString("base64")}`;
const VSCODE_LINK = `vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name: "pocketways", type: "http", url: URL_ }))}`;

const PROMPTS = [
  "What can Pocketways do?",
  "Find me a beach trip from Mumbai under ₹15,000 for 4 days in December.",
  "Compare Goa and Gokarna in December for 2 people from Bengaluru.",
  "What long weekends are coming up, and where could I go from Delhi?",
  "Plan a 5-day Kerala route from Bengaluru with a budget of ₹25,000.",
  "We are three friends starting from Delhi, Mumbai and Pune. Where should we meet for a weekend?",
  "What should I pack for Leh-Ladakh in June?",
];

const JSON_URL = (key: string, field: string, extra = "") => `{\n  "${key}": {\n    "pocketways": {\n${extra}      "${field}": "${URL_}"\n    }\n  }\n}`;

const CLIENTS: { name: string; where: string; steps?: string[]; note?: string; install?: { label: string; href: string }; body: string }[] = [
  { name: "Claude (claude.ai and Claude Desktop)", where: "Settings → Connectors → Add custom connector. Paste the address below and save. No sign-in is needed.", body: URL_ },
  { name: "Claude Code", where: "Run in a terminal:", body: `claude mcp add --transport http pocketways ${URL_}` },
  { name: "ChatGPT (paid plans only)", where: "Custom connectors are not available on the free ChatGPT plan. On a paid plan:", steps: ["Open Settings, then Connectors, then Advanced, and turn on Developer mode.", "Go back to Connectors and choose Create.", "Name it Pocketways and paste the address below as the server URL.", "Set Authentication to None, then save.", "In a new chat, switch Pocketways on from the tools menu."], note: "On the free plan, use the website, the Firefox add-on or one of the other apps below.", body: URL_ },
  { name: "Cursor", where: "One click, or add to ~/.cursor/mcp.json (or the project's .cursor/mcp.json):", install: { label: "Add to Cursor", href: CURSOR_LINK }, body: JSON_URL("mcpServers", "url") },
  { name: "VS Code (Copilot)", where: "One click, or add to .vscode/mcp.json, or run “MCP: Add Server” and choose HTTP:", install: { label: "Add to VS Code", href: VSCODE_LINK }, body: JSON_URL("servers", "url", '      "type": "http",\n') },
  { name: "Windsurf", where: "Add to ~/.codeium/windsurf/mcp_config.json:", body: JSON_URL("mcpServers", "serverUrl") },
  { name: "Gemini CLI", where: "Add to ~/.gemini/settings.json:", body: JSON_URL("mcpServers", "httpUrl") },
  { name: "Cline", where: "Open the MCP Servers panel → Configure, and add:", body: JSON_URL("mcpServers", "url", '      "type": "streamableHttp",\n') },
  { name: "Zed, Claude Desktop (config file) and other apps that only run local programs", where: "Use the mcp-remote helper, which turns a server address into a local program. Add this to the app's MCP settings:", body: `{\n  "mcpServers": {\n    "pocketways": {\n      "command": "npx",\n      "args": ["-y", "mcp-remote", "${URL_}"]\n    }\n  }\n}` },
  { name: "Any stdio app, with our own package", where: "Pocketways publishes a small bridge on npm (no dependencies, Node 18 or newer). Use it instead of mcp-remote:", body: `{\n  "mcpServers": {\n    "pocketways": {\n      "command": "npx",\n      "args": ["-y", "pocketways-mcp"]\n    }\n  }\n}` },
];

export default function Page() {
  return (
    <>
      <Header />
      <main id="main" className="mx-auto w-full max-w-[960px] px-4 pt-[92px]">
        <p className="mb-4 text-[13px] text-muted-foreground"><Link href="/" className="hover:text-primary">Home</Link> › MCP</p>
        <h1 className="text-[clamp(1.8rem,4vw,2.4rem)] font-semibold tracking-tight">Plan trips from your AI app</h1>
        <p className="mt-2 max-w-[640px] text-[15px] leading-relaxed text-muted-foreground">
          Pocketways has an open MCP server, so any AI app that supports the Model Context Protocol can search budget trips across India, cost them line by line, compare places and plan long weekends, using the same engine as this website. It is free, needs no account and works with one web address.
        </p>
        <div className="mt-4 rounded-xl border border-line bg-surface p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Server address</p>
          <p className="mt-1 break-all font-mono text-[15px] text-foreground">{URL_}</p>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-[200px_1fr]">
          <SectionNav items={TOC} orientation="vertical" className="sticky top-[92px] hidden self-start lg:flex" />
          <div className="min-w-0 pb-4">
            <Section id="what" n={1} title="What you get">
              <p>Ask your assistant things like “Where can I go from Bengaluru for 4 days in March with ₹12,000?”, “Compare Goa and Gokarna in December”, “What long weekends are coming up and where should I go on them?” or “Four of us start from different cities: where should we meet?” It calls the tools below and answers from real numbers instead of guessing.</p>
              <ul>
                <li><b>Works everywhere.</b> One standard web address (Streamable HTTP) that any current MCP app can use, plus a one-file bridge for apps that can only run local programs.</li>
                <li><b>Structured and readable.</b> Every answer has a short text summary and full structured data, with a link that opens the same trip on this site.</li>
                <li><b>Read-only and private.</b> It never changes anything and asks for nothing about you. No sign-in, no cookies.</li>
              </ul>
            </Section>

            <Section id="connect" n={2} title="Connect your app">
              <p>The address is the same everywhere; only where you paste it changes. App menus move around between versions, so if a name differs, look for “MCP”, “connectors” or “tools” in its settings.</p>
              <p><b>Can’t add a server address?</b> Some apps keep custom connectors for paid plans, or only read a settings file. In that case use the last snippet below (<code>pocketways-mcp</code>). It works in any app that has an MCP settings file, on any plan. You need <a href="https://nodejs.org" className="text-primary">Node.js</a> installed. If the file already has other settings, add the <code>"mcpServers"</code> block next to them (separated by a comma) instead of replacing the file. Then save, fully quit the app and open it again.</p>
              <div className="space-y-5">
                {CLIENTS.map((c) => (
                  <div key={c.name}>
                    <h3 className="text-[15px] font-semibold text-foreground">{c.name}</h3>
                    <p className="mt-1">{c.where}</p>
                    {c.install && <a href={c.install.href} className="mt-2 inline-flex h-9 items-center rounded-lg bg-primary px-3.5 text-[13px] font-semibold !text-primary-foreground !no-underline transition-opacity duration-200 hover:opacity-90">{c.install.label}</a>}
                    {c.steps && <ol className="mt-2 list-decimal space-y-1 pl-5">{c.steps.map((t) => <li key={t}>{t}</li>)}</ol>}
                    <div className="mt-2"><Code>{c.body}</Code></div>
                    {c.note && <p className="mt-2 text-[13px]">{c.note}</p>}
                  </div>
                ))}
              </div>
            </Section>

            <Section id="tools" n={3} title="Tools">
              <ul>
                {REGISTRY.tools.map((t) => (
                  <li key={t.name}><b>{t.name}</b>: {t.description.split(". ")[0].replace(/\.$/, "")}.</li>
                ))}
              </ul>
              <p>Every tool is read-only. Cities and places forgive spelling (“Bangalore”, “Pondicherry”), and an unknown name returns the closest matches so the assistant can fix it itself.</p>
            </Section>

            <Section id="more" n={4} title="Resources and prompts">
              <p><b>Resources</b> let an app read the catalogue directly: the starting cities, the moods, every destination, the upcoming long weekends, an explanation of how costs are worked out, and a full guide for each place at <code>pocketways://destination/&#123;id&#125;</code>.</p>
              <p><b>Prompts</b> are ready-made starting points your app may show as shortcuts: {REGISTRY.prompts.map((p) => p.title).join("; ")}.</p>
            </Section>

            <Section id="try" n={5} title="Try it and test it">
              <TestConnection />
              <p>Once connected, paste one of these into your assistant:</p>
              <PromptList prompts={PROMPTS} />
              <p>To check the connection without an AI app, use the button above, the MCP Inspector (<code>npx @modelcontextprotocol/inspector</code>, choose “Streamable HTTP” and paste the address), or send a request yourself:</p>
              <Code>{`curl -s ${URL_} \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json, text/event-stream" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"search_trips","arguments":{"from":"Mumbai","budget_per_person":15000,"days":4,"month":"December","moods":["beach"]}}}'`}</Code>
            </Section>

            <Section id="fix" n={6} title="Troubleshooting">
              <ul>
                <li><b>Pocketways does not appear, or says “Starting” for a long time.</b> Fully quit the app (from the system tray, not just the window) and open it again. Then start a new chat, because tools only appear in new chats.</li>
                <li><b>The assistant searches the web instead of using Pocketways.</b> It cannot see the tools in that chat, so the connection did not load. Check the app’s MCP or connectors list for “pocketways”. You can also say “use the Pocketways tools”.</li>
                <li><b>The settings file will not load.</b> One missing comma or brace breaks the whole file. If it already has other settings, add the <code>"mcpServers"</code> block next to them with a comma, and do not replace the file.</li>
                <li><b>The <code>npx</code> setup fails with a network or ETIMEDOUT error.</b> Your network (a VPN, proxy or company firewall) is blocking npm. Use the server address instead, which needs no npm, or download the one-file bridge from <a href="https://github.com/sunnymodi291/pocketways/blob/main/mcp/pocketways-mcp.mjs" className="text-primary">GitHub</a> and run it with Node:</li>
              </ul>
              <Code>{`{\n  "mcpServers": {\n    "pocketways": {\n      "command": "node",\n      "args": ["C:\\\\path\\\\to\\\\pocketways-mcp.mjs"]\n    }\n  }\n}`}</Code>
              <ul>
                <li><b>“Command not found” for <code>npx</code> or <code>node</code>.</b> Install <a href="https://nodejs.org" className="text-primary">Node.js</a>, then restart the app.</li>
                <li><b>“Too many requests”.</b> The limit is 600 requests an hour per address. Wait a minute and try again.</li>
                <li><b>“Unknown place”.</b> The answer lists the closest names. Your assistant can retry with one of them, or call <code>list_catalog</code>.</li>
                <li><b>Still stuck?</b> Press “Test the connection” above. If it says Connected, the server is fine and the problem is in the app’s settings.</li>
              </ul>
            </Section>

            <Section id="notes" n={7} title="Good to know">
              <ul>
                <li><b>Estimates, not quotes.</b> Prices are planning estimates from our own cost model, not live fares or hotel rates. Confirm before booking.</li>
                <li><b>Fair use.</b> Up to 600 requests an hour per address. Over that you get a polite “try again” answer.</li>
                <li><b>Privacy.</b> The server sees what the assistant sends it (cities, budgets, dates) and your internet address, briefly, to apply the limit. We keep daily counts of which tool was called and which app connected, with no address, question or trip details. See the <Link href="/privacy">privacy policy</Link>.</li>
                <li><b>Machine-readable description:</b> <a href="/.well-known/mcp.json">/.well-known/mcp.json</a>. Protocol versions 2025-06-18, 2025-03-26 and 2024-11-05 are supported.</li>
              </ul>
            </Section>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
