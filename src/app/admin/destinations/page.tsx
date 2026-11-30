import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminDestinations } from "@/components/admin-destinations";
import { isAdmin } from "@/lib/admin";
import { loadCatalogFresh } from "@/lib/catalog-server";

export const metadata: Metadata = { title: "Edit content", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Page() {
  if (!(await isAdmin())) notFound(); // looks like any missing page to everyone else
  return <AdminDestinations initial={await loadCatalogFresh()} />;
}