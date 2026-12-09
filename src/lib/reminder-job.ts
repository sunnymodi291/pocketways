import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { authUsers, reminders, userData } from "@/db/schema";
import { sendEmail } from "./email";
import { pushToUser } from "./push-server";
import { ensureCatalog } from "./catalog-server";
import { IATA, destOf, evaluate, guideState, itinerary, originOf, type DayPlan } from "./engine";
import { getFare } from "./fares";
import { addDaysStr, diffDays, todayIST } from "./reminder-dates";
import { fareEmail, firstName, isBad, tripEmail, weatherEmail, type Day } from "./reminder-emails";
import { unsubscribeUrl } from "./unsubscribe";

async function forecast(lat: number, lng: number): Promise<Day[]> {
  const url = "https://api.open-meteo.com/v1/forecast?" + new URLSearchParams({
    latitude: lat.toFixed(2), longitude: lng.toFixed(2), daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max", timezone: "auto", forecast_days: "16",
  });
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!r?.ok) return [];
  const d = ((await r.json()) as { daily?: Record<string, number[] | string[]> }).daily;
  if (!d?.time) return [];
  const n = (k: string, i: number) => Number((d[k] as number[] | undefined)?.[i] ?? 0);
  return (d.time as string[]).map((date, i) => ({ date, code: n("weather_code", i), rain: n("precipitation_probability_max", i), min: Math.round(n("temperature_2m_min", i)), max: Math.round(n("temperature_2m_max", i)) }));
}

export interface JobResult { checked: number; sent: number; removed: number; skipped: string[] }

/** Sends the reminders that are due today. Safe to run more than once a day: nothing is sent twice. */
export async function runReminders(): Promise<JobResult> {
  await ensureCatalog();
  const db = await getDb();
  const out: JobResult = { checked: 0, sent: 0, removed: 0, skipped: [] };
  const today = todayIST();
  const rows = await db
    .select({ r: reminders, email: authUsers.email, name: authUsers.name, edits: userData.edits })
    .from(reminders)
    .innerJoin(authUsers, eq(authUsers.id, reminders.userId))
    .leftJoin(userData, eq(userData.userId, reminders.userId))
    .limit(500);

  for (const { r, email, name, edits } of rows) {
    out.checked++;
    const d = destOf(r.destId);
    const o = originOf(r.fromId);
    if (!d || !o || !email) { await db.delete(reminders).where(eq(reminders.id, r.id)); out.removed++; continue; }
    const who = firstName(name);
    const sent = { ...r.sent };
    const unsub = unsubscribeUrl(r.userId);
    const mark = async (key: string) => { sent[key] = today; await db.update(reminders).set({ sent }).where(eq(reminders.id, r.id)); out.sent++; };
    const base = { who, d, o, unsub };

    if (r.kind === "trip" && r.startDate && r.days) {
      const start = r.startDate;
      const end = addDaysStr(start, r.days - 1);
      const until = diffDays(start, today);
      if (diffDays(end, today) < -1) { await db.delete(reminders).where(eq(reminders.id, r.id)); out.removed++; continue; }
      const st = guideState({ from: o.id, days: r.days, month: Number(start.slice(5, 7)) });
      const ev = evaluate(st, d);
      const days = until >= 0 && until <= 15 ? (await forecast(d.lat, d.lng)).filter((x) => x.date >= start && x.date <= end) : [];

      if (until === 1 && !sent.dayBefore) {
        // the traveller's own edited itinerary, if they made one
        const mine = (edits as Record<string, DayPlan[]> | null)?.[`${d.id}|${o.id}|${r.days}`];
        const edited = mine?.length === r.days;
        const mail = tripEmail({ ...base, start, end, days: r.days, ev, plan: edited ? mine! : itinerary(st, ev), edited, forecast: days });
        if (await sendEmail({ to: email, ...mail }, "tripReminder")) { await mark("dayBefore"); await pushToUser(r.userId, { title: `${d.name} is tomorrow`, body: "Your itinerary and packing list are ready.", url: "/", tag: `trip-${r.id}` }, "tripReminder"); }
      }

      if (until >= 0 && until <= 3 && !sent.weather && days.some(isBad)) {
        if (await sendEmail({ to: email, ...weatherEmail({ ...base, start, end, days: r.days, forecast: days }) }, "weatherAlert")) await mark("weather");
      }
    }

    if (r.kind === "fare" && r.month && r.threshold) {
      const now = new Date(today + "T12:00:00");
      const year = now.getFullYear() + (r.month < now.getMonth() + 1 ? 1 : 0);
      const ym = `${year}-${String(r.month).padStart(2, "0")}`;
      if (diffDays(`${ym}-${new Date(year, r.month, 0).getDate()}`, today) < 0) { await db.delete(reminders).where(eq(reminders.id, r.id)); out.removed++; continue; }
      const from = IATA[r.fromId], to = IATA[r.destId];
      if (!from || !to) continue;
      const f = await getFare(from, to, ym);
      if (f.status !== "ok") { out.skipped.push(`${r.id}: fares ${f.status}`); continue; }
      const price = f.data.price;
      const recently = sent.fare && diffDays(today, sent.fare) < 7;
      if (f.data.found && typeof price === "number" && price < r.threshold && !recently) {
        const mail = fareEmail({ ...base, month: r.month, year, price, threshold: r.threshold, stops: Number(f.data.transfers ?? 0), from, to, today, link: typeof f.data.link === "string" ? f.data.link : undefined });
        if (await sendEmail({ to: email, ...mail }, "fareAlert")) { await mark("fare"); await pushToUser(r.userId, { title: `Flights to ${d.name} dropped`, body: `Now from ₹${Math.round(price).toLocaleString("en-IN")}, under your ₹${r.threshold.toLocaleString("en-IN")} alert.`, url: "/", tag: `fare-${r.id}` }, "fareAlert"); }
      }
    }
  }
  return out;
}