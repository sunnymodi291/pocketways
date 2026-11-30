import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminDashboard } from "@/components/admin/dashboard";
import { keyOfSlug } from "@/components/admin/sections";
import { isAdmin } from "@/lib/admin";
import { loadCatalogFresh } from "@/lib/catalog-server";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ section?: string[] }> }) {
  if (!(await isAdmin())) notFound(); // looks like any missing page to everyone else
  const { section = [] } = await params;
  if (section.length > 1 || !keyOfSlug(section[0] ?? "")) notFound();
  return <AdminDashboard initial={await loadCatalogFresh()} />;
}