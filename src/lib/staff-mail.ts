import { adminEmailList } from "./admin-emails";
import { SITE, layout, sendEmail, type EmailSpec } from "./email";

const FOOTER = "This is a message about the Pocketways admin team.";
const first = (name?: string) => name?.trim().split(/\s+/)[0] || undefined;

async function toAdmins(subject: string, spec: Omit<EmailSpec, "footer">) {
  const m = layout({ ...spec, footer: FOOTER });
  await Promise.all(adminEmailList().map((to) => sendEmail({ to, subject, ...m }).catch(() => false)));
}

/** Tells the admins that someone asked to become an editor. Never throws. */
export async function mailEditorRequest(r: { name: string; email: string; note: string }) {
  try {
    await toAdmins(`${r.name || r.email} wants to become an editor`, {
      preheader: "Approve or decline from the Editors page.",
      eyebrow: "Editor request",
      heading: "Someone wants to help",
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
export async function mailEditorApproved(to: string, name?: string) {
  try {
    const m = layout({
      preheader: "You can now edit destinations, cities and vibes.",
      eyebrow: "Editor access",
      heading: "You're an editor now",
      name: first(name),
      intro: [
        "An admin approved your request. You can now edit destinations, home cities and vibes.",
        "Every change you save is sent to an admin first, and shows in the app once it is approved.",
      ],
      cta: { label: "Open the editor dashboard", href: `${SITE}/admin/destinations` },
      footer: FOOTER,
    });
    await sendEmail({ to, subject: "You're now an editor on Pocketways", ...m });
  } catch (e) { console.error("approval email", e); }
}
