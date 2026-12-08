/** Money notes for places outside India. The visa note itself is written by the admin on each destination. */
export interface Money { code: string; name: string; note?: string }

const EUR: Money = { code: "EUR", name: "Euro" };
const BY_COUNTRY: Record<string, Money> = {
  thailand: { code: "THB", name: "Thai baht" },
  singapore: { code: "SGD", name: "Singapore dollar" },
  malaysia: { code: "MYR", name: "Malaysian ringgit" },
  indonesia: { code: "IDR", name: "Indonesian rupiah", note: "Prices run into lakhs of rupiah, so check the zeros." },
  vietnam: { code: "VND", name: "Vietnamese dong", note: "Prices run into lakhs of dong, so check the zeros." },
  "united arab emirates": { code: "AED", name: "UAE dirham" },
  "sri lanka": { code: "LKR", name: "Sri Lankan rupee" },
  nepal: { code: "NPR", name: "Nepali rupee", note: "Indian ₹100 and smaller notes are widely accepted; ₹500 and ₹2000 notes can be refused, so carry smaller ones." },
  bhutan: { code: "BTN", name: "Bhutanese ngultrum", note: "Pegged one to one with the rupee and Indian rupees are accepted, but ₹500 and ₹2000 notes can be refused." },
  maldives: { code: "MVR", name: "Maldivian rufiyaa", note: "Resorts usually price in US dollars." },
  japan: { code: "JPY", name: "Japanese yen", note: "Many small shops and temples still take cash only." },
  "south korea": { code: "KRW", name: "South Korean won" },
  switzerland: { code: "CHF", name: "Swiss franc" },
  "united kingdom": { code: "GBP", name: "Pound sterling" },
  "united states": { code: "USD", name: "US dollar" },
  turkey: { code: "TRY", name: "Turkish lira" },
  egypt: { code: "EGP", name: "Egyptian pound" },
  mauritius: { code: "MUR", name: "Mauritian rupee" },
  "hong kong": { code: "HKD", name: "Hong Kong dollar" },
  cambodia: { code: "USD", name: "US dollar", note: "US dollars are widely used alongside the riel, so carry clean small notes." },
  philippines: { code: "PHP", name: "Philippine peso" },
  australia: { code: "AUD", name: "Australian dollar" },
  georgia: { code: "GEL", name: "Georgian lari" },
  azerbaijan: { code: "AZN", name: "Azerbaijani manat" },
  kenya: { code: "KES", name: "Kenyan shilling" },
  oman: { code: "OMR", name: "Omani rial" },
  qatar: { code: "QAR", name: "Qatari riyal" },
  france: EUR, italy: EUR, spain: EUR, greece: EUR, germany: EUR, netherlands: EUR, austria: EUR, portugal: EUR, ireland: EUR, finland: EUR, croatia: EUR,
};
const ALIAS: Record<string, string> = { uae: "united arab emirates", dubai: "united arab emirates", uk: "united kingdom", england: "united kingdom", scotland: "united kingdom", usa: "united states", us: "united states", america: "united states", bali: "indonesia", "south korea (korea)": "south korea", korea: "south korea", "sri lanka (ceylon)": "sri lanka" };

/** The money used in a country (as typed on the destination), or null when we don't know it. */
export function moneyFor(country?: string): Money | null {
  const k = (country ?? "").trim().toLowerCase();
  return BY_COUNTRY[ALIAS[k] ?? k] ?? null;
}

/** "₹10,000 is about 4,100 THB": rounds to a sensible size so a rough rate doesn't pretend to be exact. */
export function convert(inr: number, perInr: number): number {
  const v = inr * perInr;
  const step = v >= 100000 ? 1000 : v >= 10000 ? 100 : v >= 100 ? 10 : v >= 10 ? 1 : 0.1;
  return Math.round(v / step) * step;
}
