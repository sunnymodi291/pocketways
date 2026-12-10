import { and, eq, isNull, lt } from "drizzle-orm";
import { getDb } from "@/db";
import { catalogChanges, staffRequests } from "@/db/schema";
import { adminEmailList } from "./admin-emails";
import { allAdminEmails } from "./staff-roles";
import { SITE, layout, sendEmail, type EmailSpec } from "./email";
import { emailsLeft } from "./email-stats";
import { emailOn } from "./settings";

const FOOTER = "This is a message about the Pocketways admin team.";
const first = (name?: string) => name?.trim().split(/\s+/)[0] || undefined;

async function toAdmins(subject: string, spec: Omit<EmailSpec, "footer">) {
  const m = layout({ ...spec, footer: FOOTER });
  await Promise.all((await allAdminEmails()).map((to) => sendEmail({ to, subject, ...m }, "adminAlerts").catch(() => false)));
}

/** Tells the admins that someone asked to become an editor. Never throws. */
export async function mailEditorRequest(r: { name: string; email: string; note: string; reminder?: boolean }) {
  try {
    await toAdmins(`${r.reminder ? "Reminder: " : ""}${r.name || r.email} wants to become an editor`, {
      preheader: "Approve or decline from the Editors page.",
      eyebrow: r.reminder ? "Reminder" : "Editor request",
      heading: r.reminder ? "Still waiting for your answer" : "Someone wants to help",
      intro: [`${r.name || r.email} asked for editor access. Editors can change destinations, cities and vibes, and you approve every change.`],
      blocks: [{ type: "summary", rows: [["Name", r.name || "Not given"], ["Email", r.email], ...(r.note ? ([["Note", r.note]] as [string, string][]) : [])] }],
      cta: { label: "Review the request", href: `${SITE}/admin/team` },
    });
  } catch (e) { console.error("editor request email", e); }
}

/** Tells the admins that an editor sent a change for approval. Never throws. */
export async function mailChangeSubmitted(c: { author: string; kind: string; name: string; isNew: boolean }) {
  try {
    await toAdmins(`${c.author} sent a change for approval: ${c.name}`, {
      preheader: `${c.isNew ? "New" : "Edited"} ${c.kind} waiting for you.`,
      eyebrow: "Waiting for approval",
      heading: "A change needs your OK",
      intro: [`${c.author} ${c.isNew ? "added" : "edited"} the ${c.kind} “${c.name}”. It shows in the app only after you approve it.`],
      cta: { label: "Review the change", href: `${SITE}/admin/changes` },
    });
  } catch (e) { console.error("change email", e); }
}

/** Tells someone their editor request was approved. Never throws. */
export async function mailEditorApproved(to: string, name?: string, requested = true) {
  try {
    const m = layout({
      preheader: "You can now edit destinations, cities and vibes.",
      eyebrow: "Editor access",
      heading: "You're an editor now",
      name: first(name),
      intro: [
        requested ? "An admin approved your request. You can now edit destinations, home cities and vibes." : "An admin gave you editor access. You can now edit destinations, home cities and vibes.",
        "Every change you save is sent to an admin first, and shows in the app once it is approved.",
      ],
      cta: { label: "Open the editor dashboard", href: `${SITE}/admin/destinations` },
      footer: FOOTER,
    });
    await sendEmail({ to, subject: "You're now an editor on Pocketways", ...m }, "editorNotices");
  } catch (e) { console.error("approval email", e); }
}

/** Tells someone an owner made them an admin. Never throws. */
export async function mailAdminGranted(to: string, name?: string) {
  try {
    const m = layout({
      preheader: "You can now use every admin tool.",
      eyebrow: "Admin access",
      heading: "You're an admin now",
      name: first(name),
      intro: ["An owner made you an admin on Pocketways. You can now use every admin tool, including users, settings and the editor team.", "Sign in with this email address to open the dashboard."],
      cta: { label: "Open the admin dashboard", href: `${SITE}/admin` },
      footer: FOOTER,
    });
    await sendEmail({ to, subject: "You're now an admin on Pocketways", ...m }, "editorNotices");
  } catch (e) { console.error("admin email", e); }
}

/** Tells the owners (the emails in ADMIN_EMAILS) that someone was made an admin, and by whom. Never throws. */
export async function mailAdminAdded(who: string, by: string) {
  try {
    const to = adminEmailList().filter((e) => e !== who.toLowerCase());
    if (!to.length) return;
    const m = layout({
      preheader: `${who} is now an admin.`,
      eyebrow: "Admin added",
      heading: "A new admin was added",
      intro: [`${by} made ${who} an admin. They can now use every admin tool.`, "If you didn't expect this, remove their access from Admin, Users, and check the audit log."],
      blocks: [{ type: "summary", rows: [["New admin", who], ["Made by", by]] }],
      cta: { label: "See team changes", href: `${SITE}/admin/audit-log` },
      footer: FOOTER,
    });
    await Promise.all(to.map((t) => sendEmail({ to: t, subject: `${who} was made an admin on Pocketways`, ...m }, "adminAlerts").catch(() => false)));
  } catch (e) { console.error("admin added email", e); }
}

/** Tells the owners that an admin lost access, and by whom. Never throws. */
export async function mailAdminRemoved(who: string, by: string) {
  try {
    const to = adminEmailList().filter((e) => e !== who.toLowerCase());
    if (!to.length) return;
    const m = layout({
      preheader: `${who} is no longer an admin.`,
      eyebrow: "Admin removed",
      heading: "An admin was removed",
      intro: [`${by} removed ${who} as an admin. They can no longer use the admin tools.`, "If this was not expected, check the audit log."],
      blocks: [{ type: "summary", rows: [["Removed", who], ["Removed by", by]] }],
      cta: { label: "See team changes", href: `${SITE}/admin/audit-log` },
      footer: FOOTER,
    });
    await Promise.all(to.map((t) => sendEmail({ to: t, subject: `${who} was removed as an admin on Pocketways`, ...m }, "adminAlerts").catch(() => false)));
  } catch (e) { console.error("admin removed email", e); }
}

/** Tells someone their admin or editor access was removed. Never throws. */
export async function mailAccessRemoved(to: string, role: "admin" | "editor", name?: string) {
  try {
    const m = layout({
      preheader: `Your ${role} access on Pocketways was removed.`,
      eyebrow: "Access changed",
      heading: `Your ${role} access was removed`,
      name: first(name),
      intro: [`An admin removed your ${role} access, so the dashboard is no longer available to you.`, "You can keep using Pocketways as usual."],
      footer: FOOTER,
    });
    await sendEmail({ to, subject: `Your ${role} access on Pocketways was removed`, ...m }, "editorNotices");
  } catch (e) { console.error("access removed email", e); }
}

/** Tells an editor that an admin rejected their change, with the admin's reason if there is one. Never throws. */
export async function mailChangeRejected(to: string, c: { name?: string; kind: string; item: string; note?: string | null }) {
  try {
    const m = layout({
      preheader: `Your change to ${c.item} was not approved.`,
      eyebrow: "Change not approved",
      heading: "Your change wasn't approved",
      name: first(c.name),
      intro: [`An admin looked at your change to the ${c.kind} “${c.item}” and did not approve it, so it has not gone live.`, "You can edit it and send it again."],
      blocks: c.note ? [{ type: "note", tone: "warn", text: `Admin's note: ${c.note}` }] : [],
      cta: { label: "Open the editor dashboard", href: `${SITE}/admin/changes` },
      footer: FOOTER,
    });
    await sendEmail({ to, subject: `Your change to ${c.item} wasn't approved`, ...m }, "editorNotices");
  } catch (e) { console.error("rejection email", e); }
}

/** Tells someone their request for editor access was declined. Never throws. */
export async function mailEditorDeclined(to: string, name?: string) {
  try {
    const m = layout({
      preheader: "Your request for editor access was not approved.",
      eyebrow: "Editor access",
      heading: "Your request wasn't approved",
      name: first(name),
      intro: ["An admin looked at your request to become an editor and did not approve it this time.", "Thanks for offering to help. You can keep using Pocketways as usual."],
      footer: FOOTER,
    });
    await sendEmail({ to, subject: "About your Pocketways editor request", ...m }, "editorNotices");
  } catch (e) { console.error("decline email", e); }
}

const REMIND_AFTER = 24 * 3600; // a request or change nobody has answered for a day

/**
 * One reminder to the admins, once, for each editor request or waiting change that has been left for a day.
 * Everything due goes in a single email, and each item is marked so it is never reminded about again.
 * Run by the daily job. Returns how many items it reminded about.
 */
export async function remindAdmins(): Promise<number> {
  if (!(await emailOn("adminAlerts")) || (await emailsLeft()) <= 0) return 0; // switched off or today's limit used up: nothing is marked as reminded, so it is not lost
  const db = await getDb();
  const now = Math.floor(Date.now() / 1000);
  const old = now - REMIND_AFTER;
  const reqs = await db.select().from(staffRequests).where(and(isNull(staffRequests.reminded), lt(staffRequests.created, old)));
  const changes = await db.select().from(catalogChanges).where(and(eq(catalogChanges.status, "pending"), isNull(catalogChanges.reminded), lt(catalogChanges.created, old)));
  if (!reqs.length && !changes.length) return 0;

  const rows: [string, string][] = [
    ...reqs.map((r): [string, string] => ["Wants to be an editor", r.name || r.email]),
    ...changes.map((c): [string, string] => {
      const d = c.data as Record<string, unknown>;
      return [`${c.authorName || c.authorEmail} changed`, String(c.kind === "vibe" ? d.label : d.name) || c.itemId];
    }),
  ];
  const n = rows.length;
  await toAdmins(`Reminder: ${n} ${n === 1 ? "item is" : "items are"} still waiting for you`, {
    preheader: "These have been waiting for a day.",
    eyebrow: "Reminder",
    heading: "Still waiting for you",
    intro: ["This is a one-time reminder. These have been waiting for more than a day and are not repeated."],
    blocks: [{ type: "summary", rows }],
    cta: { label: reqs.length && !changes.length ? "Open the Editors page" : "Review what's waiting", href: `${SITE}/admin/${reqs.length && !changes.length ? "team" : "changes"}` },
    ...(reqs.length && changes.length ? { secondary: { label: "Editor requests are on the Editors page", href: `${SITE}/admin/team` } } : {}),
  });
  await db.update(staffRequests).set({ reminded: now }).where(and(isNull(staffRequests.reminded), lt(staffRequests.created, old)));
  await db.update(catalogChanges).set({ reminded: now }).where(and(eq(catalogChanges.status, "pending"), isNull(catalogChanges.reminded), lt(catalogChanges.created, old)));
  return n;
}
