import { and, desc, eq, gte } from "drizzle-orm";
import { getDb } from "@/db";
import { authUsers, fareHistory, fareTips, userData } from "@/db/schema";
import { sendEmail } from "./email";
import { pushToUser } from "./push-server";
import { ensureCatalog } from "./catalog-server";
import { IATA, destOf, originOf } from "./engine";
import { findDrop, mentionedRecently, monthsAhead, WINDOW_DAYS } from "./fare-tips";
import { getFare } from "./fares";
import { addDaysStr, todayIST } from "./reminder-dates";
import { fareTipsEmail, firstName } from "./reminder-emails";
import { unsubscribeUrl } from "./unsubscribe";

const MAX_ROUTES = 5; // places per person, newest saved first
const MAX_IN_MAIL = 3;

/** The places a person cares about: their saved trips, newest first. */
export const watchedPlaces = (saved: { id: string; savedAt?: number }[]) =>
  [...new Map([...saved].sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0)).map((s) => [s.id, s.id])).values()].slice(0, MAX_ROUTES);

/** Emails people who opted in when a place they saved is clearly cheaper than usual. Safe to run twice a day. */
export async function runFareTips(): Promise<{ people: number; sent: number; checked: number }> {
  await ensureCatalog();
  const db = await getDb();
  const today = todayIST();
  const out = { people: 0, sent: 0, checked: 0 };
  const rows = await db
    .select({ t: fareTips, email: authUsers.email, name: authUsers.name, saved: userData.saved })
    .from(fareTips)
    .innerJoin(authUsers, eq(authUsers.id, fareTips.userId))
    .leftJoin(userData, eq(userData.userId, fareTips.userId))
    .limit(500);

  for (const { t, email, name, saved } of rows) {
    const o = originOf(t.fromId), from = IATA[t.fromId];
    if (!o || !from || !email) continue;
    out.people++;
    const drops: Parameters<typeof fareTipsEmail>[0]["drops"] = [];
    const sent = { ...t.sent };
    for (const id of watchedPlaces(saved ?? [])) {
      const d = destOf(id), to = IATA[id];
      if (!d || !to) continue;
      for (const m of monthsAhead(today)) {
        const key = `${id}-${m.ym}`;
        if (mentionedRecently(sent, key, today)) continue;
        out.checked++;
        const f = await getFare(from, to, m.ym);
        if (f.status !== "ok" || !f.data.found || typeof f.data.price !== "number") continue;
        const hist = await db.select({ day: fareHistory.day, price: fareHistory.price }).from(fareHistory)
          .where(and(eq(fareHistory.fromId, from), eq(fareHistory.toId, to), eq(fareHistory.month, m.ym), gte(fareHistory.day, addDaysStr(today, -WINDOW_DAYS))))
          .orderBy(desc(fareHistory.day)).limit(WINDOW_DAYS + 1);
        const drop = findDrop(hist, today, f.data.price);
        if (drop) drops.push({ d, o, month: m.month, year: m.year, ...drop, stops: Number(f.data.transfers ?? 0), link: typeof f.data.link === "string" ? f.data.link : undefined, key });
      }
    }
    if (!drops.length) continue;
    drops.sort((a, b) => b.saves - a.saves);
    const top = drops.slice(0, MAX_IN_MAIL);
    const mail = fareTipsEmail({ who: firstName(name), unsub: unsubscribeUrl(t.userId), today, drops: top });
    if (await sendEmail({ to: email, ...mail }, "fareTip")) {
      for (const x of top) if (x.key) sent[x.key] = today;
      await db.update(fareTips).set({ sent }).where(eq(fareTips.userId, t.userId));
      const best = top[0];
      await pushToUser(t.userId, { title: `Cheaper flights to ${best.d.name}`, body: `${best.month} is about ₹${Math.round(best.saves).toLocaleString("en-IN")} less than usual.`, url: "/", tag: "fare-tip" }, "fareTip");
      out.sent++;
    }
  }
  return out;
}
