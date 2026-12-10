import { LEGAL } from "./legal-config";
import { watchEmailCap } from "./alerts";
import { emailsLeft, recordEmail } from "./email-stats";
import { emailOn, type EmailKind } from "./settings";

export const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3100").replace(/\/$/, "");
/** Where email images load from. A mail app cannot reach localhost, so on a local server the live site serves the logo. */
const IMG_SITE = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])/.test(SITE) ? "https://pocketways.vercel.app" : SITE;

export interface Mail { to: string; subject: string; text: string; html: string }

/**
 * Sends one email through Brevo's transactional API (https://developers.brevo.com).
 * Needs BREVO_API_KEY and a sender address verified in Brevo (BREVO_SENDER_EMAIL, optional BREVO_SENDER_NAME).
 * Returns false (and logs) when email is not configured, the admin switched this kind of email off, or the send fails.
 * Every email says what kind it is, so the admin's switches (Settings page) can turn each kind on or off.
 * "test" is the admin's own test message and ignores the switches.
 */
export async function sendEmail(m: Mail, kind: EmailKind | "test"): Promise<boolean> {
  if (kind !== "test") {
    if (!(await emailOn(kind))) return false;
    if ((await emailsLeft()) <= 0) { console.warn("email not sent: the daily email limit is reached"); return false; }
  }
  const key = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL;
  if (!key || !senderEmail) { console.warn("email not configured: set BREVO_API_KEY and BREVO_SENDER_EMAIL"); return false; }
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      sender: { name: process.env.BREVO_SENDER_NAME || LEGAL.product, email: senderEmail },
      to: [{ email: m.to }],
      subject: m.subject,
      htmlContent: m.html,
      textContent: m.text,
    }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!r?.ok) console.error("email failed", r?.status, await r?.text().catch(() => ""));
  await recordEmail(kind, !!r?.ok);
  if (r?.ok && kind !== "adminAlerts" && kind !== "test") void watchEmailCap();
  return !!r?.ok;
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* ---------------------------------------------------------------- layout */
const C = { orange: "#f3652f", ink: "#1c1c1c", body: "#3d342e", muted: "#77685f", line: "#efd9cb", page: "#fff3ec", soft: "#fff8f3", good: "#2e9d57", warn: "#c2410c" };
const FONT = "-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export type Block =
  /** key facts in a tidy card */
  | { type: "summary"; title?: string; rows: [string, string][] }
  /** time label on the left, text on the right */
  | { type: "timeline"; title: string; rows: { label: string; text: string }[] }
  /** small day cards: weather */
  | { type: "weather"; title: string; days: { label: string; icon: string; hi: number; lo: number; rain: number; flag?: boolean }[] }
  /** a short highlighted message */
  | { type: "note"; tone: "info" | "warn" | "good"; text: string };

export interface EmailSpec {
  /** inbox preview text */
  preheader: string;
  /** small label above the heading, e.g. "Trip reminder" */
  eyebrow: string;
  heading: string;
  /** first name, if we have one */
  name?: string;
  intro: string[];
  blocks?: Block[];
  cta?: { label: string; href: string };
  /** a quieter second link */
  secondary?: { label: string; href: string };
  /** reminder emails carry a one-click unsubscribe link; team emails leave it out */
  unsubscribe?: string;
  /** replaces the usual "you asked for this" line at the bottom */
  footer?: string;
}

const tableOpen = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate">`;

function blockHtml(b: Block): string {
  if (b.type === "summary") {
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0;background:${C.soft};border:1px solid ${C.line};border-radius:12px">
${b.title ? `<tr><td colspan="2" style="padding:14px 16px 4px;font:700 12px ${FONT};letter-spacing:.6px;text-transform:uppercase;color:${C.muted}">${esc(b.title)}</td></tr>` : ""}
${b.rows.map(([k, v], i) => `<tr><td style="padding:${i === 0 && !b.title ? 14 : 6}px 8px 6px 16px;font:13px ${FONT};color:${C.muted};width:38%;vertical-align:top">${esc(k)}</td><td style="padding:${i === 0 && !b.title ? 14 : 6}px 16px 6px 0;font:600 14px ${FONT};color:${C.ink}">${esc(v)}</td></tr>`).join("")}
<tr><td colspan="2" style="height:8px;line-height:8px;font-size:0">&nbsp;</td></tr></table>`;
  }
  if (b.type === "timeline") {
    return `<p style="margin:22px 0 8px;font:700 12px ${FONT};letter-spacing:.6px;text-transform:uppercase;color:${C.orange}">${esc(b.title)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-left:3px solid ${C.orange}">
${b.rows.map((r) => `<tr><td style="padding:6px 0 6px 14px;width:92px;vertical-align:top;font:700 11px ${FONT};letter-spacing:.4px;text-transform:uppercase;color:${C.muted}">${esc(r.label)}</td><td style="padding:6px 0;font:14px/1.45 ${FONT};color:${C.body}">${esc(r.text)}</td></tr>`).join("")}</table>`;
  }
  if (b.type === "weather") {
    const per = 4;
    const rows: (typeof b.days)[] = [];
    for (let i = 0; i < b.days.length; i += per) rows.push(b.days.slice(i, i + per));
    return `<p style="margin:22px 0 8px;font:700 12px ${FONT};letter-spacing:.6px;text-transform:uppercase;color:${C.orange}">${esc(b.title)}</p>
${rows.map((r) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="6" style="margin:0 -6px"><tr>${r.map((d) => `<td width="${Math.floor(100 / per)}%" align="center" style="background:${d.flag ? "#fff1e8" : C.soft};border:1px solid ${d.flag ? C.orange : C.line};border-radius:10px;padding:10px 4px;vertical-align:top">
<div style="font:700 12px ${FONT};color:${C.ink}">${esc(d.label)}</div><div style="font-size:22px;line-height:30px">${d.icon}</div>
<div style="font:700 14px ${FONT};color:${C.ink}">${d.hi}°<span style="font-weight:400;color:${C.muted}"> / ${d.lo}°</span></div>
<div style="font:12px ${FONT};color:${d.rain >= 50 ? C.orange : C.muted}">${d.rain}% rain</div></td>`).join("")}${Array.from({ length: per - r.length }, () => `<td width="${Math.floor(100 / per)}%"></td>`).join("")}</tr></table>`).join("")}`;
  }
  const col = b.tone === "warn" ? C.warn : b.tone === "good" ? C.good : C.orange;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0"><tr><td style="border-left:4px solid ${col};background:${C.soft};padding:12px 14px;font:14px/1.45 ${FONT};color:${C.body};border-radius:0 10px 10px 0">${esc(b.text)}</td></tr></table>`;
}

/** One layout for every reminder: branded header, personal greeting, facts, a button and an unsubscribe link. */
export function layout(s: EmailSpec) {
  const hello = s.name ? `Hi ${s.name},` : "Hi there,";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(s.heading)}</title></head>
<body style="margin:0;padding:0;background:${C.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(s.preheader)}${"&nbsp;&zwnj;".repeat(40)}</div>
${tableOpen}<tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid ${C.line};border-radius:16px;overflow:hidden">
<tr><td style="padding:18px 26px;border-top:4px solid ${C.orange};border-bottom:1px solid ${C.line}"><img src="${IMG_SITE}/icons/icon-192.png" width="36" height="36" alt="" style="display:inline-block;vertical-align:middle;width:36px;height:36px;border-radius:10px;background:${C.orange};border:0"><span style="font:700 18px ${FONT};color:${C.ink};vertical-align:middle;margin-left:10px;letter-spacing:-.3px">${esc(LEGAL.product)}</span></td></tr>
<tr><td style="padding:26px 26px 8px">
<p style="margin:0 0 6px;font:700 12px ${FONT};letter-spacing:.7px;text-transform:uppercase;color:${C.orange}">${esc(s.eyebrow)}</p>
<h1 style="margin:0 0 14px;font:700 26px/1.2 ${FONT};letter-spacing:-.4px;color:${C.ink}">${esc(s.heading)}</h1>
<p style="margin:0 0 8px;font:600 15px/1.5 ${FONT};color:${C.ink}">${esc(hello)}</p>
${s.intro.map((l) => `<p style="margin:0 0 10px;font:15px/1.55 ${FONT};color:${C.body}">${esc(l)}</p>`).join("")}
${(s.blocks ?? []).map(blockHtml).join("\n")}
${s.cta ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 6px"><tr><td style="background:${C.orange};border-radius:10px"><a href="${esc(s.cta.href)}" style="display:inline-block;padding:13px 24px;font:700 15px ${FONT};color:#fff;text-decoration:none">${esc(s.cta.label)}</a></td></tr></table>` : ""}
${s.secondary ? `<p style="margin:6px 0 0;font:13px ${FONT}"><a href="${esc(s.secondary.href)}" style="color:${C.orange}">${esc(s.secondary.label)}</a></p>` : ""}
</td></tr>
<tr><td style="padding:18px 26px 24px"><p style="margin:0;padding-top:14px;border-top:1px solid ${C.line};font:12px/1.55 ${FONT};color:${C.muted}">${esc(s.footer ?? `You are getting this because you asked for it on ${LEGAL.product}. Prices and times are estimates, so confirm before you book or travel.`)}</p></td></tr>
</table>
${s.unsubscribe ? `<p style="max-width:560px;margin:14px 0 0;font:12px/1.5 ${FONT};color:${C.muted}">Don't want these? <a href="${esc(s.unsubscribe)}" style="color:${C.muted}">Stop all reminder emails</a> with one click.</p>` : ""}
</td></tr></table></body></html>`;

  const plain = (b: Block): string[] => {
    if (b.type === "summary") return [...(b.title ? [b.title.toUpperCase()] : []), ...b.rows.map(([k, v]) => `${k}: ${v}`), ""];
    if (b.type === "timeline") return [b.title.toUpperCase(), ...b.rows.map((r) => `${r.label}: ${r.text}`), ""];
    if (b.type === "weather") return [b.title.toUpperCase(), ...b.days.map((d) => `${d.label}: ${d.hi}°/${d.lo}°C, ${d.rain}% rain${d.flag ? " (heads-up)" : ""}`), ""];
    return [b.text, ""];
  };
  const text = [
    s.eyebrow.toUpperCase(), s.heading, "", hello, ...s.intro, "",
    ...(s.blocks ?? []).flatMap(plain),
    ...(s.cta ? [`${s.cta.label}: ${s.cta.href}`] : []),
    ...(s.secondary ? [`${s.secondary.label}: ${s.secondary.href}`] : []),
    "", s.footer ?? "You are getting this because you asked for it. Prices and times are estimates, so confirm before you book or travel.",
    ...(s.unsubscribe ? [`Stop all reminder emails: ${s.unsubscribe}`] : []),
  ].join("\n");
  return { html, text };
}