import { auth } from "@/auth";
import { adminId } from "@/lib/admin";
import { LEGAL } from "@/lib/legal-config";
import { SITE, layout, sendEmail } from "@/lib/email";
import { emailUsage } from "@/lib/email-stats";
import { fail, ok, readJson } from "@/lib/http";
import { actorEmail, audit } from "@/lib/audit";
import { checkSetting, defOf, getSettings, isSettingKey, saveSettings, type SettingKey } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** Whether the email service is set up. Says nothing about the key itself. */
const emailService = () => ({ configured: !!process.env.BREVO_API_KEY && !!process.env.BREVO_SENDER_EMAIL, sender: process.env.BREVO_SENDER_EMAIL ?? null });

/** The switches and whether email can be sent at all. Admins only. */
export async function GET() {
  if (!(await adminId())) return fail(404, "not found");
  return ok({ settings: await getSettings(), email: emailService(), usage: await emailUsage() });
}

/**
 * { changes: { "email.fareAlert": false, "limit.splitPerHour": 10, ... } } saves those settings (each checked against its rules).
 * { test: true } sends a test email to the signed-in admin, whatever the switches say.
 */
export async function PUT(req: Request) {
  const me = await adminId();
  if (!me) return fail(404, "not found");
  let b: { changes?: unknown; test?: unknown };
  try { b = (await readJson(req)) as typeof b; } catch { return fail(400, "bad json"); }

  if (b.test === true) {
    const to = (await auth())?.user?.email;
    if (!to) return fail(400, "your account has no email address");
    if (!emailService().configured) return fail(503, "email is not set up: BREVO_API_KEY and BREVO_SENDER_EMAIL are missing");
    const m = layout({
      preheader: "Your email setup works.",
      eyebrow: "Test email",
      heading: "Email is working",
      intro: [`This is a test from the ${LEGAL.product} admin Settings page. If you can read it, travellers and the team can get emails too.`],
      cta: { label: "Back to Settings", href: `${SITE}/admin/settings` },
      footer: "Sent because an admin pressed Send test email. Nobody else got it.",
    });
    const sent = await sendEmail({ to, subject: `${LEGAL.product} test email`, ...m }, "test");
    return sent ? ok({ sent: true, to }) : fail(502, "the email service refused it, check the sender address and key");
  }

  const raw = b.changes;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return fail(400, "bad data");
  const patch: Partial<Record<SettingKey, boolean | number | string>> = {};
  for (const [k, v] of Object.entries(raw)) {
    const c = checkSetting(k, v);
    if (!isSettingKey(k) || !c.ok) return fail(400, c.ok ? `bad setting: ${k}` : c.error);
    patch[k] = c.value;
  }
  if (!Object.keys(patch).length) return fail(400, "nothing to change");
  try {
    const before = await getSettings();
    const saved = await saveSettings(patch, me);
    const who = await actorEmail();
    const show = (v: unknown) => (typeof v === "boolean" ? (v ? "on" : "off") : typeof v === "string" ? `"${v}"` : String(v));
    for (const k of Object.keys(patch) as SettingKey[]) {
      if (before[k] !== saved[k]) await audit(who, "Setting changed", `${defOf(k)?.label ?? k}: ${show(before[k])} to ${show(saved[k])}`);
    }
    return ok({ settings: saved, email: emailService(), usage: await emailUsage() });
  } catch (e) {
    console.error("settings", e);
    return fail(500, "server error");
  }
}
