import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { authUsers, reminders } from "@/db/schema";
import { SITE, layout, sendEmail } from "./email";
import { IATA, MONTHS, destOf, evaluate, guideState, itinerary, originOf } from "./engine";
import { getFare } from "./fares";
import { addDaysStr, diffDays, todayIST } from "./reminder-dates";
import { unsubscribeUrl } from "./unsubscribe";

const fmtInr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
const niceDate = (s: string) => new Date(s + "T12:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

interface Day { date: string; rain: number; min: number; max: number }
async function forecast(lat: number, lng: number): Promise<Day[]> {
  const url = "https://api.open-meteo.com/v1/forecast?" + new URLSearchParams({
    latitude: lat.toFixed(2), longitude: lng.toFixed(2), daily: "temperature_2m_max,temperature_2m_min,precipitation_probability_max", timezone: "auto", forecast_days: "10",
  });
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!r?.ok) return [];
  const d = ((await r.json()) as { daily?: Record<string, number[] | string[]> }).daily;
  if (!d?.time) return [];
  return (d.time as string[]).map((date, i) => ({ date, rain: Number((d.precipitation_probability_max as number[])?.[i] ?? 0), min: Math.round(Number((d.temperature_2m_min as number[])?.[i])), max: Math.round(Number((d.temperature_2m_max as number[])?.[i])) }));
}

export interface JobResult { checked: number; sent: number; removed: number; skipped: string[] }

/** Sends the reminders that are due today. Safe to run more than once a day: nothing is sent twice. */
export async function runReminders(): Promise<JobResult> {
  const db = await getDb();
  const out: JobResult = { checked: 0, sent: 0, removed: 0, skipped: [] };
  const today = todayIST();
  const rows = await db.select({ r: reminders, email: authUsers.email }).from(reminders).innerJoin(authUsers, eq(authUsers.id, reminders.userId)).limit(500);

  for (const { r, email } of rows) {
    out.checked++;
    const d = destOf(r.destId);
    const o = originOf(r.fromId);
    if (!d || !o || !email) { await db.delete(reminders).where(eq(reminders.id, r.id)); out.removed++; continue; }
    const sent = { ...r.sent };
    const unsub = unsubscribeUrl(r.userId);
    const mark = async (key: string) => { sent[key] = today; await db.update(reminders).set({ sent }).where(eq(reminders.id, r.id)); out.sent++; };

    if (r.kind === "trip" && r.startDate && r.days) {
      const until = diffDays(r.startDate, today);
      if (diffDays(addDaysStr(r.startDate, r.days - 1), today) < -1) { await db.delete(reminders).where(eq(reminders.id, r.id)); out.removed++; continue; }
      const link = `${SITE}/#from=${o.id}&days=${r.days}&trip=${d.id}`;

      if (until === 1 && !sent.dayBefore) {
        const st = guideState({ from: o.id, days: r.days, month: Number(r.startDate.slice(5, 7)) });
        const day1 = itinerary(st, evaluate(st, d))[0];
        const lines = [`Your ${r.days}-day ${d.name} trip from ${o.name} starts tomorrow, ${niceDate(r.startDate)}.`, `Day 1: ${day1.title}.`, ...day1.slots.filter((s) => s.kind !== "meal").slice(0, 3).map((s) => `${s.time}: ${s.text}`), "Check your tickets, ID and charger before you sleep."];
        const mail = layout({ heading: `${d.name} starts tomorrow`, lines, cta: { label: "Open your plan", href: link }, unsubscribe: unsub });
        if (await sendEmail({ to: email, subject: `${d.name} starts tomorrow`, ...mail })) await mark("dayBefore");
      }

      if (until >= 0 && until <= 3 && !sent.weather) {
        const end = addDaysStr(r.startDate, r.days - 1);
        const bad = (await forecast(d.lat, d.lng)).filter((x) => x.date >= r.startDate! && x.date <= end);
        const notes = [
          ...bad.filter((x) => x.rain >= 60).map((x) => `${niceDate(x.date)}: rain likely (${x.rain}%). Carry a rain jacket and keep an indoor option.`),
          ...bad.filter((x) => x.min <= 8).map((x) => `${niceDate(x.date)}: cold, down to ${x.min}°C. Pack warm layers.`),
          ...bad.filter((x) => x.max >= 36).map((x) => `${niceDate(x.date)}: very hot, up to ${x.max}°C. Plan sightseeing early and late.`),
        ];
        if (notes.length) {
          const mail = layout({ heading: `Weather heads-up for ${d.name}`, lines: ["Here is what the forecast says for your trip dates:", ...notes.slice(0, 6)], cta: { label: "Open your plan", href: link }, unsubscribe: unsub });
          if (await sendEmail({ to: email, subject: `Weather heads-up for ${d.name}`, ...mail })) await mark("weather");
        }
      }
    }

    if (r.kind === "fare" && r.month && r.threshold) {
      const now = new Date(today + "T12:00:00");
      const year = now.getFullYear() + (r.month < now.getMonth() + 1 ? 1 : 0);
      const lastDay = `${year}-${String(r.month).padStart(2, "0")}-${new Date(year, r.month, 0).getDate()}`;
      if (diffDays(lastDay, today) < 0) { await db.delete(reminders).where(eq(reminders.id, r.id)); out.removed++; continue; }
      const a = IATA[r.fromId], b = IATA[r.destId];
      if (!a || !b) continue;
      const f = await getFare(a, b, `${year}-${String(r.month).padStart(2, "0")}`);
      if (f.status !== "ok") { out.skipped.push(`${r.id}: fares ${f.status}`); continue; }
      const price = f.data.price;
      const recently = sent.fare && diffDays(today, sent.fare) < 7;
      if (f.data.found && typeof price === "number" && price < r.threshold && !recently) {
        const mail = layout({
          heading: `Fare dropped: ${o.name} to ${d.name}`,
          lines: [`Return flights for ${MONTHS[r.month - 1]} are now from ${fmtInr(price)} per person, below your ${fmtInr(r.threshold)} alert.`, "Fares change quickly, so check the price before you book."],
          cta: { label: "See the fare", href: typeof f.data.link === "string" && f.data.link ? f.data.link : `${SITE}/#from=${o.id}&trip=${d.id}` },
          unsubscribe: unsub,
        });
        if (await sendEmail({ to: email, subject: `Fare dropped: ${o.name} to ${d.name}`, ...mail })) await mark("fare");
      }
    }
  }
  return out;
}