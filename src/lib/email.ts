import { LEGAL } from "./legal-config";

export const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3100").replace(/\/$/, "");

export interface Mail { to: string; subject: string; text: string; html: string }

/**
 * Sends one email through Brevo's transactional API (https://developers.brevo.com).
 * Needs BREVO_API_KEY and a sender address verified in Brevo (BREVO_SENDER_EMAIL, optional BREVO_SENDER_NAME).
 * Returns false (and logs) when email is not configured or the send fails.
 */
export async function sendEmail(m: Mail): Promise<boolean> {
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
  return !!r?.ok;
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** One simple, readable layout for every reminder. */
export function layout({ heading, lines, cta, unsubscribe }: { heading: string; lines: string[]; cta?: { label: string; href: string }; unsubscribe: string }) {
  const html = `<!doctype html><html><body style="margin:0;background:#fff3ec;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#111">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" style="max-width:520px;background:#fff;border:1px solid #efd9cb;border-radius:14px"><tr><td style="padding:24px">
<div style="font-weight:700;font-size:16px;color:#f3652f">${esc(LEGAL.product)}</div>
<h1 style="font-size:22px;margin:14px 0 10px;letter-spacing:-.3px">${esc(heading)}</h1>
${lines.map((l) => `<p style="margin:0 0 10px;font-size:15px;line-height:1.5;color:#3d342e">${esc(l)}</p>`).join("")}
${cta ? `<p style="margin:18px 0 6px"><a href="${esc(cta.href)}" style="display:inline-block;background:#f3652f;color:#fff;text-decoration:none;font-weight:600;font-size:14px;padding:10px 18px;border-radius:10px">${esc(cta.label)}</a></p>` : ""}
</td></tr></table>
<p style="max-width:520px;font-size:12px;color:#77685f;margin:14px 0 0;line-height:1.5">You get this because you asked for a reminder on ${esc(LEGAL.product)}. <a href="${esc(unsubscribe)}" style="color:#77685f">Stop all reminder emails</a>. Prices are estimates; confirm before you book.</p>
</td></tr></table></body></html>`;
  const text = [heading, "", ...lines, ...(cta ? ["", `${cta.label}: ${cta.href}`] : []), "", `Stop all reminder emails: ${unsubscribe}`].join("\n");
  return { html, text };
}