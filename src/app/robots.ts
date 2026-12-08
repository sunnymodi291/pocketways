import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/poll/", "/split/", "/pack/", "/account"] }, sitemap: `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3100"}/sitemap.xml` };
}
