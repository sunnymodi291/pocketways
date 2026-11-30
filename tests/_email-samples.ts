import { destOf, evaluate, guideState, itinerary, originOf } from "@/lib/engine";
import { fareEmail, tripEmail, weatherEmail, type Day } from "@/lib/reminder-emails";

export const unsub = "https://pocketways.vercel.app/api/unsubscribe?u=USER&t=TOKEN";
const fc = (start: string): Day[] => Array.from({ length: 4 }, (_, i) => {
  const dt = new Date(start + "T12:00:00"); dt.setDate(dt.getDate() + i);
  return { date: dt.toISOString().slice(0, 10), code: [0, 61, 2, 95][i], rain: [10, 70, 20, 80][i], min: 21 + i, max: 30 + i * 2 };
});
export function samples() {
  const goa = destOf("goa")!, mum = originOf("mumbai")!, manali = destOf("manali")!, del = originOf("delhi")!;
  const stGoa = guideState({ from: mum.id, days: 4, month: 12 });
  const evGoa = evaluate(stGoa, goa);
  const stMan = guideState({ from: del.id, days: 5, month: 6 });
  const evMan = evaluate(stMan, manali);
  const planMan = itinerary(stMan, evMan).map((d) => ({ ...d }));
  planMan[0].slots = [{ time: "Morning", kind: "sight", text: "Breakfast with the Beas river view, then Old Manali cafés" }, ...planMan[0].slots.slice(1)];
  return {
    asha: tripEmail({ who: "Asha", d: goa, o: mum, start: "2026-12-25", end: "2026-12-28", days: 4, ev: evGoa, plan: itinerary(stGoa, evGoa), edited: false, forecast: fc("2026-12-25"), unsub }),
    rohan: tripEmail({ who: "Rohan", d: manali, o: del, start: "2027-06-10", end: "2027-06-14", days: 5, ev: evMan, plan: planMan, edited: true, forecast: [], unsub }),
    weather: weatherEmail({ who: "Asha", d: goa, o: mum, start: "2026-12-25", end: "2026-12-28", days: 4, forecast: fc("2026-12-25"), unsub }),
    fare: fareEmail({ who: "Rohan", d: goa, o: del, month: 12, year: 2026, price: 4980, threshold: 5400, stops: 0, from: "DEL", to: "GOI", today: "2026-11-30", unsub }),
    fareNoName: fareEmail({ d: manali, o: del, month: 6, year: 2027, price: 6120, threshold: 6500, stops: 1, from: "DEL", to: "KUU", today: "2026-11-30", unsub }),
  };
}