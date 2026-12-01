import { weather, type WxKey } from "./engine";
import type { Destination, Group } from "./types";

export interface PackItem { id: string; label: string; note?: string }
export interface PackGroup { title: string; items: PackItem[] }

const it = (id: string, label: string, note?: string): PackItem => ({ id, label, note });

/**
 * What to pack for a trip, worked out from the place (climate, home or abroad, what it is known for), the month's
 * weather, how many days and who is going. Ids are stable (not translated or counted) so ticks survive a change of days.
 */
export function packingList(d: Destination, month: number, days: number, group: Group = "couple"): PackGroup[] {
  const wx: WxKey = weather(d, month).k;
  const tags = d.tags.join(" ").toLowerCase();
  const cold = wx === "cold" || wx === "freezing";
  const hot = wx === "hot" || wx === "warm";
  const rainy = wx === "rainy";
  const tops = Math.min(Math.max(days, 2), 7);
  const kids = group === "family" || d.kids === true;

  const docs: PackItem[] = [it("id", "Government photo ID", "Aadhaar, driving licence or passport"), it("tickets", "Tickets and booking confirmations", "Keep a copy offline too")];
  if (d.intl) docs.push(it("passport", "Passport", "Valid for 6 months after you return"), it("visa", d.visa ? `Visa: ${d.visa}` : "Visa or e-visa papers"), it("forex", "Foreign currency and a forex card"), it("insurance", "Travel insurance papers"));
  else docs.push(it("cash", "Some cash", "Small notes for autos, tips and tolls"));

  const clothes: PackItem[] = [
    it("tops", `${tops} tops`, days > 7 ? "Plan to rewash once" : undefined),
    it("bottoms", `${Math.min(Math.ceil(days / 2) + 1, 4)} bottoms`),
    it("underwear", `${Math.min(days + 1, 8)} sets of innerwear and socks`),
    it("sleep", "Nightwear"),
    it("shoes", "Comfortable walking shoes"),
  ];
  if (cold) clothes.push(it("jacket", wx === "freezing" ? "Heavy down jacket" : "Warm jacket"), it("thermals", "Thermal innerwear"), it("woollens", "Cap, gloves and woollen socks"));
  else if (d.clim === "hill" || d.clim === "high") clothes.push(it("layer", "A light jacket or fleece", "Evenings are cooler than days"));
  if (hot) clothes.push(it("cotton", "Light cotton clothes"), it("hat", "Hat or cap"));
  if (d.clim === "beach" || tags.includes("beach")) clothes.push(it("swim", "Swimwear"), it("flipflops", "Flip-flops"), it("cover", "A cover-up or sarong"));
  if (rainy) clothes.push(it("raincoat", "Raincoat or light poncho"), it("quick", "Quick-dry clothes"), it("spare", "A spare pair of footwear that can get wet"));
  if (d.clim === "desert") clothes.push(it("scarf", "Scarf or dupatta", "Against sun and dust"));
  if (d.intl && d.clim === "gulf") clothes.push(it("modest", "Modest clothes for malls and mosques", "Shoulders and knees covered"));

  const gear: PackItem[] = [it("bag", "Daypack for the day"), it("bottle", "Reusable water bottle"), it("lock", "A small lock for your bag")];
  if (d.clim === "beach" || hot) gear.push(it("sunscreen", "Sunscreen"), it("shades", "Sunglasses"));
  if (d.clim === "beach") gear.push(it("drybag", "Dry bag or zip pouches for your phone"));
  if (d.clim === "high") gear.push(it("lipbalm", "Lip balm and sunscreen", "The sun is strong at height"), it("shades", "Sunglasses"));
  if (/trek|adventure|hike|camp/.test(tags)) gear.push(it("trek", "Trekking shoes and socks"), it("torch", "Torch or headlamp"), it("poles", "Walking stick", "Optional"));
  if (rainy) gear.push(it("umbrella", "Umbrella"), it("bagcover", "Rain cover or plastic bags for your bag"));
  if (/wildlife|safari|forest/.test(tags)) gear.push(it("binoculars", "Binoculars", "Optional"), it("earth", "Earth-tone clothes for safaris"));

  const health: PackItem[] = [it("meds", "Your regular medicines"), it("firstaid", "Basic first aid: plasters, antiseptic, pain relief"), it("ors", "ORS sachets"), it("sanitizer", "Hand sanitizer and wet wipes")];
  if (rainy || d.clim === "trop" || d.clim === "beach") health.push(it("repellent", "Mosquito repellent"));
  if (d.clim === "high") health.push(it("altitude", "Altitude sickness tablets", "Ask your doctor first"), it("acclimatise", "Plan a rest day on arrival", "Do not climb high on day one"));
  if (d.intl) health.push(it("vaccines", "Any vaccination papers the country asks for"));

  const tech: PackItem[] = [it("charger", "Phone charger and a cable"), it("powerbank", "Power bank"), it("offline", "Offline maps downloaded")];
  if (d.intl) tech.push(it("adapter", "Universal travel adapter"), it("roaming", "An international roaming pack or local SIM"));
  if (tags.includes("photo") || /scenic|heritage|nature/.test(tags)) tech.push(it("camera", "Camera and spare memory card", "Optional"));

  const out: PackGroup[] = [{ title: "Documents and money", items: docs }, { title: "Clothes", items: clothes }, { title: "Gear", items: gear }, { title: "Health", items: health }, { title: "Tech", items: tech }];
  if (kids) out.push({ title: "With kids", items: [it("k-snacks", "Snacks and a favourite toy or book"), it("k-meds", "Kids' medicines and a thermometer"), it("k-extra", "An extra set of clothes in the day bag"), it("k-docs", "Birth certificate or school ID", "Some hotels and flights ask")] });
  // an item can be added by two rules (sunglasses): keep the first
  return out.map((g) => ({ ...g, items: g.items.filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i) }));
}

/** The list as plain text for sharing, with ticked items marked. */
export function packingText(title: string, groups: PackGroup[], done: Set<string>, extra: string[] = []): string {
  const lines = [`*${title}*`, ""];
  for (const g of groups) {
    lines.push(`*${g.title}*`);
    for (const x of g.items) lines.push(`${done.has(x.id) ? "[x]" : "[ ]"} ${x.label}${x.note ? ` (${x.note})` : ""}`);
    lines.push("");
  }
  if (extra.length) lines.push("*My extras*", ...extra.map((e) => `[ ] ${e}`), "");
  return lines.join("\n").trim();
}
