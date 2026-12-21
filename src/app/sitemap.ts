import type { MetadataRoute } from "next";
import { STATIC_PAGES } from "@/lib/pages";
import { UNDER_AMOUNTS, UNDER_CITIES } from "@/lib/guide-config";
import { ensureCatalog } from "@/lib/catalog-server";

const base = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3100";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { destinations } = await ensureCatalog();
  return [
    { url: base, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/guides`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${base}/long-weekends`, changeFrequency: "weekly", priority: 0.6 },
    { url: `${base}/multi-city`, changeFrequency: "monthly", priority: 0.6 },
    ...STATIC_PAGES.filter((p) => ["/privacy", "/terms", "/disclosure", "/about", "/help"].includes(p)).map((p) => ({ url: `${base}${p}`, changeFrequency: "yearly" as const, priority: 0.2 })),
    ...destinations.map((d) => ({ url: `${base}/guides/${d.id}`, changeFrequency: "monthly" as const, priority: 0.7 })),
    ...UNDER_CITIES.flatMap((c) => UNDER_AMOUNTS.map((a) => ({ url: `${base}/guides/under-${a}-from-${c}`, changeFrequency: "weekly" as const, priority: 0.6 }))),
  ];
}
