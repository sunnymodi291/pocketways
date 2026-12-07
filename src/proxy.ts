import { NextResponse, type NextRequest } from "next/server";
import { staffMember } from "@/lib/admin";
import { getSettings } from "@/lib/settings";

/** Kept open during maintenance, so an admin can sign in and turn it off, and the daily job still runs. */
const OPEN_DURING_MAINTENANCE = ["/admin", "/api/admin", "/api/auth", "/api/cron"];
const isOpen = (path: string) => OPEN_DURING_MAINTENANCE.some((p) => path === p || path.startsWith(`${p}/`));

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const DEFAULT_MESSAGE = "We are making Pocketways better and will be back shortly.";
const HEADERS = { "Cache-Control": "no-store", "Retry-After": "600", "X-Robots-Tag": "noindex" };

/** What visitors get while maintenance mode is on: a plain page (or JSON for the API) with status 503. */
function maintenance(req: NextRequest, message: string, staff: boolean) {
  const text = message || DEFAULT_MESSAGE;
  if (req.nextUrl.pathname.startsWith("/api/")) return NextResponse.json({ error: text, maintenance: true }, { status: 503, headers: HEADERS });
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="color-scheme" content="dark light"><title>Back soon | Pocketways</title>
<style>
*{box-sizing:border-box}
html,body{height:100%;margin:0}
body{font-family:-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;background:#111;color:#fff3ec;display:grid;place-items:center;overflow:hidden;position:relative}
.blob{position:fixed;border-radius:50%;filter:blur(70px);opacity:.35;pointer-events:none;animation:drift 14s ease-in-out infinite alternate}
.b1{width:420px;height:420px;background:#f3652f;top:-120px;left:-100px}
.b2{width:360px;height:360px;background:#ffb04a;bottom:-120px;right:-80px;animation-delay:-6s}
.b3{width:260px;height:260px;background:#e0457b;top:40%;right:20%;opacity:.18;animation-delay:-3s}
main{position:relative;z-index:1;width:min(92vw,560px);text-align:center;padding:36px 28px 28px;border:1px solid rgba(255,255,255,.1);border-radius:28px;background:rgba(24,24,24,.62);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-shadow:0 30px 80px rgba(0,0,0,.45)}
.route{position:relative;width:560px;height:96px;margin:-6px 0 6px calc(50% - 280px)}
@media (max-width:620px){.route{transform:scale(.58);transform-origin:top center;margin-bottom:-36px}}
.route>svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.arc{fill:none;stroke:rgba(255,255,255,.28);stroke-width:2;stroke-dasharray:3 8;stroke-linecap:round}
.pin{fill:#f3652f}.trail{fill:none;stroke:#ffb04a;stroke-width:3;stroke-linecap:round;stroke-dasharray:14 120;stroke-dashoffset:14;filter:drop-shadow(0 0 4px rgba(255,176,74,.8));animation:trail 5.5s linear infinite}.rip{fill:none;stroke:#ffb04a;stroke-width:2;transform-box:fill-box;transform-origin:center;opacity:0;animation:rip 5.5s ease-out infinite}
.plane{position:absolute;left:0;top:0;width:28px;height:28px;margin:-14px 0 0 -14px;offset-path:path("M 40 80 Q 140 20 230 30 A 22 22 0 1 0 230 -14 A 22 22 0 1 0 230 30 Q 400 10 520 80");offset-rotate:auto 45deg;color:#ffb04a;animation:fly 5.5s linear infinite}
.logo{position:absolute;left:50%;bottom:0;transform:translateX(-50%);width:64px;height:64px;border-radius:20px;background:#f3652f;display:grid;place-items:center;font-size:32px;box-shadow:0 10px 30px rgba(243,101,47,.5)}
.ic{width:1em;height:1em;display:block}.plane .ic{width:28px;height:28px}.logo{color:#fff}.logo .ic{width:34px;height:34px}.tips .ic{display:inline-block;vertical-align:-2px;width:14px;height:14px;margin-right:4px}.logo{overflow:hidden}.logo .ic{grid-area:1/1}.lp{animation:lplane 2.6s cubic-bezier(.2,.8,.2,1) infinite}.lpin{opacity:0;animation:lpin 2.6s cubic-bezier(.2,.8,.2,1) infinite}
h1{margin:14px 0 8px;font-size:clamp(30px,6vw,40px);letter-spacing:-.8px;line-height:1.1}
h1 em{font-style:normal;background:linear-gradient(90deg,#ff8a4c,#f3652f,#ffb04a);-webkit-background-clip:text;background-clip:text;color:transparent}
p{margin:0 auto;max-width:42ch;font-size:17px;line-height:1.55;color:#d9c9bf}
.bar{height:6px;margin:26px auto 14px;width:min(70%,280px);border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden}
.bar i{display:block;height:100%;width:40%;border-radius:99px;background:linear-gradient(90deg,#f3652f,#ffb04a);animation:slide 1.8s ease-in-out infinite}
.status{font-size:13px;color:#a8978c;display:inline-flex;align-items:center;gap:8px}
.status b{width:8px;height:8px;border-radius:50%;background:#ffb04a;animation:pulse 1.6s ease-out infinite}
.tips{margin:22px 0 0;display:flex;flex-wrap:wrap;justify-content:center;gap:8px}
.tips span{font-size:12.5px;padding:6px 12px;border-radius:99px;border:1px solid rgba(255,255,255,.12);color:#cdbdb2;background:rgba(255,255,255,.04)}
footer{margin-top:26px;padding-top:16px;border-top:1px solid rgba(255,255,255,.08);font-size:12.5px}
footer a{color:#8f8077;text-decoration:none}
footer a:hover{color:#ffb04a;text-decoration:underline}
@keyframes drift{to{transform:translate(60px,40px) scale(1.12)}}
@keyframes fly{0%{offset-distance:0%;opacity:0}10%{opacity:1}90%{opacity:1}100%{offset-distance:100%;opacity:0}}
@keyframes lplane{0%,18%{transform:none;opacity:1;animation-timing-function:cubic-bezier(.8,0,.8,.2)}34%{transform:translate(64px,-64px);opacity:0}84%{transform:translate(-64px,64px);opacity:0;animation-timing-function:cubic-bezier(.2,.8,.2,1)}100%{transform:none;opacity:1}}@keyframes lpin{0%,34%{transform:translateY(-64px);opacity:0;animation-timing-function:cubic-bezier(.2,.8,.2,1)}50%{transform:none;opacity:1}68%{transform:none;opacity:1;animation-timing-function:cubic-bezier(.8,0,.8,.2)}84%,100%{transform:translateY(64px);opacity:0}}
@keyframes trail{0%{stroke-dashoffset:14}100%{stroke-dashoffset:-100}}@keyframes rip{0%,86%{opacity:0;transform:scale(1)}88%{opacity:.9}100%{opacity:0;transform:scale(5)}}@keyframes slide{0%{transform:translateX(-110%)}100%{transform:translateX(280%)}}
@keyframes pulse{0%{box-shadow:0 0 0 0 rgba(255,176,74,.6)}100%{box-shadow:0 0 0 10px rgba(255,176,74,0)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.lpin{display:none}.lp{opacity:1}.plane{offset-distance:50%}.trail,.rip{display:none}}
@media (prefers-color-scheme:light){body{background:#fff3ec;color:#1c1c1c}main{background:rgba(255,255,255,.78);border-color:#efd9cb;box-shadow:0 30px 70px rgba(243,101,47,.15)}p{color:#5c4d44}.arc{stroke:rgba(0,0,0,.25)}.status{color:#77685f}.tips span{color:#5c4d44;border-color:#efd9cb;background:#fff8f3}footer{border-color:#efd9cb}footer a{color:#77685f}.bar{background:#efd9cb}}
</style></head>
<body><div class="blob b1"></div><div class="blob b2"></div><div class="blob b3"></div>
<main>
<div class="route" aria-hidden="true"><svg viewBox="0 0 560 96" preserveAspectRatio="none"><path class="arc" d="M 40 80 Q 140 20 230 30 A 22 22 0 1 0 230 -14 A 22 22 0 1 0 230 30 Q 400 10 520 80"/><path class="trail" pathLength="100" d="M 40 80 Q 140 20 230 30 A 22 22 0 1 0 230 -14 A 22 22 0 1 0 230 30 Q 400 10 520 80"/><circle class="rip" cx="520" cy="80" r="5"/><circle class="pin" cx="40" cy="80" r="5"/><circle class="pin" cx="520" cy="80" r="5"/></svg><span class="plane"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></svg></span><div class="logo"><svg class="ic lp" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 22h20"/><path d="M6.36 17.4 4 17l-2-4 1.1-.55a2 2 0 0 1 1.8 0l.17.1a2 2 0 0 0 1.8 0L8 12 5 6l.9-.45a2 2 0 0 1 2.09.2l4.02 3a2 2 0 0 0 2.1.2l4.19-2.06a2.41 2.41 0 0 1 1.73-.17L21 7a1.4 1.4 0 0 1 .87 1.99l-.38.76c-.23.46-.6.84-1.07 1.08L7.58 17.2a2 2 0 0 1-1.22.18Z"/></svg><svg class="ic lpin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg></div></div>
<h1>We'll be <em>right back</em></h1>
<p>${esc(text)}</p>
<div class="bar" aria-hidden="true"><i></i></div>
<div class="status"><b></b>Packing a few things. Your trips and sheets are safe.</div>
<div class="tips" aria-hidden="true"><span><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15"/><path d="M9 3.236v15"/></svg> Plans are saved</span><span><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/></svg> Splits are safe</span><span><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg> Back shortly</span></div>
${staff ? `<footer><a href="/admin" rel="nofollow">Open the admin dashboard</a></footer>` : ""}
</main></body></html>`;
  return new NextResponse(html, { status: 503, headers: { ...HEADERS, "Content-Type": "text/html; charset=utf-8" } });
}

/**
 * Two jobs, one front door.
 * 1. Maintenance mode (admin Settings): visitors get the "back soon" page before anything is rendered.
 * 2. Poll and split-costs links are for signed-in people: with no session cookie at all, the visitor is sent to the
 *    homepage before anything is rendered, so not even a loading screen shows. A cookie that is present but expired
 *    or forged is caught by the page itself, which checks the session properly.
 */
export default async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (!isOpen(path)) {
    const s = await getSettings(); // cached for a few seconds; falls back to "not in maintenance" if the database can't be read
    if (s["maintenance.on"]) {
      // the way into the admin area is shown only to a signed-in admin or editor; everyone else just sees the page
      const hasSession = req.cookies.has("authjs.session-token") || req.cookies.has("__Secure-authjs.session-token");
      const staff = hasSession ? !!(await staffMember().catch(() => null)) : false;
      return maintenance(req, s["maintenance.message"], staff);
    }
  }

  const [, area, id = ""] = path.split("/");
  if (area !== "poll" && area !== "split") return NextResponse.next();
  const signedIn = req.cookies.has("authjs.session-token") || req.cookies.has("__Secure-authjs.session-token");
  if (signedIn) return NextResponse.next();
  const to = req.nextUrl.clone();
  to.pathname = "/";
  to.search = /^[a-f0-9]{8}$/.test(id) ? `?next=${encodeURIComponent(`/${area}/${id}`)}` : area === "split" ? `?next=${encodeURIComponent("/split")}` : "";
  return NextResponse.redirect(to);
}

// every page and API route, but not Next's own files or anything with a file extension (icons, manifest, robots, sitemap)
export const config = { matcher: ["/((?!_next/|.*\\.[a-zA-Z0-9]+$).*)"] };
