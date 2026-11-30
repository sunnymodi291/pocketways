import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminDashboard } from "@/components/admin/dashboard";
import { isAdmin } from "@/lib/admin";
import { loadCatalogFresh } from "@/lib/catalog-server";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Page() {
  if (!(await isAdmin())) notFound(); // looks like any missing page to everyone else
  return <AdminDashboard initial={await loadCatalogFresh()} />;
}