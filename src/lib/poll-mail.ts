import { and, eq, gt, inArray, isNull, lte } from "drizzle-orm";
import { getDb } from "@/db";
import { authUsers, polls, votes, type PollOption } from "@/db/schema";
import { ensureCatalog } from "./catalog-server";
import { SITE, layout, sendEmail } from "./email";
import { emailsLeft } from "./email-stats";
import { emailOn } from "./settings";
import { destOf, originOf } from "./engine";

const optKey = (o: PollOption) => `${o.id}|${o.from}|${o.days}`;
const first = (name?: string | null) => name?.trim().split(/\s+/)[0] || undefined;
/** Only polls that closed in the last two days are emailed by the daily job, so old closed polls never get a surprise email. */
const RECENT = 2 * 24 * 3600;

export interface Tally { key: string; label: string; votes: number }

/** The options with their vote counts, best first, and the winner(s): everything tied for most votes (none when nobody voted). */
export function tally(options: PollOption[], picks: string[][]): { rows: Tally[]; winners: Tally[]; voters: number } {
  const counts = new Map<string, number>(options.map((o) => [optKey(o), 0]));
  for (const p of picks) for (const k of new Set(p)) if (counts.has(k)) counts.set(k, (counts.get(k) ?? 0) + 1);
  const label = (o: PollOption) => `${destOf(o.id)?.name ?? o.id} from ${originOf(o.from)?.name ?? o.from}, ${o.days} days`;
  const rows = options.map((o) => ({ key: optKey(o), label: label(o), votes: counts.get(optKey(o)) ?? 0 })).sort((a, b) => b.votes - a.votes);
  const top = rows[0]?.votes ?? 0;
  return { rows, winners: top > 0 ? rows.filter((r) => r.votes === top) : [], voters: picks.filter((p) => p.length > 0).length };
}

/**
 * Emails the result of a closed poll to the person who made it and to everyone who voted while signed in.
 * It claims the poll first (notified is set only if it was empty), so no matter how many things notice the poll has
 * closed, the email goes out once. Returns how many emails were sent. Never throws.
 */
export async function sendPollResults(pollId: string): Promise<number> {
  try {
    if (!(await emailOn("pollResults"))) return 0; // switched off: leave the poll unmarked so it is emailed once the switch is back on
    if ((await emailsLeft()) <= 0) return 0; // today's email limit is used up: leave it unmarked and try again tomorrow
    const db = await getDb();
    const now = Math.floor(Date.now() / 1000);
    const [poll] = await db.update(polls).set({ notified: now }).where(and(eq(polls.id, pollId), isNull(polls.notified), lte(polls.closes, now))).returning();
    if (!poll) return 0; // not closed yet, or already emailed
    await ensureCatalog();
    const rows = await db.select().from(votes).where(eq(votes.pollId, pollId));
    const t = tally(poll.options, rows.map((r) => r.picks));
    if (!t.voters) return 0; // nobody voted: nothing to report

    const ids = [...new Set([...(poll.creator ? [poll.creator] : []), ...rows.filter((r) => r.picks.length && r.userId).map((r) => r.userId as string)])];
    const people = ids.length ? await db.select({ id: authUsers.id, name: authUsers.name, email: authUsers.email }).from(authUsers).where(inArray(authUsers.id, ids)) : [];
    const win = t.winners.length === 1 ? `${t.winners[0].label} won` : `A tie: ${t.winners.map((w) => w.label).join(" / ")}`;
    let sent = 0;
    for (const p of people) {
      if (!p.email) continue;
      const m = layout({
        preheader: win,
        eyebrow: "Poll results",
        heading: `Voting is over: ${poll.title}`,
        name: first(p.name),
        intro: [t.winners.length === 1 ? `The group picked ${t.winners[0].label}, with ${t.winners[0].votes} of ${t.voters} votes.` : `It is a tie between ${t.winners.length} trips, each with ${t.winners[0].votes} of ${t.voters} votes.`],
        blocks: [{ type: "summary", title: "Final votes", rows: t.rows.map((r): [string, string] => [r.label, `${r.votes} ${r.votes === 1 ? "vote" : "votes"}`]) }, ...(t.winners.length > 1 ? [{ type: "note" as const, tone: "info" as const, text: "Time to talk it over, or run a quick second poll with only the tied trips." }] : [])],
        cta: { label: "See the results", href: `${SITE}/poll/${poll.id}` },
        footer: "You are getting this because you made this poll or voted in it on Pocketways.",
      });
      if (await sendEmail({ to: p.email, subject: `Results: ${poll.title}`, ...m }, "pollResults")) sent++;
    }
    return sent;
  } catch (e) {
    console.error("poll results email", e);
    return 0;
  }
}

/** Daily job: polls whose deadline passed on its own (nobody pressed End poll) and have not been emailed yet. */
export async function sendDuePollResults(): Promise<number> {
  const db = await getDb();
  const now = Math.floor(Date.now() / 1000);
  const due = await db.select({ id: polls.id }).from(polls).where(and(isNull(polls.notified), lte(polls.closes, now), gt(polls.closes, now - RECENT))).limit(50);
  let sent = 0;
  for (const p of due) sent += await sendPollResults(p.id);
  return sent;
}
