import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AdminDashboard } from "@/components/admin/dashboard";
import { canOpen, keyOfSlug } from "@/components/admin/sections";
import { staffMember } from "@/lib/admin";
import { loadCatalogFresh } from "@/lib/catalog-server";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ section?: string[] }> }) {
  const me = await staffMember();
  if (!me) notFound(); // looks like any missing page to everyone else
  const { section = [] } = await params;
  const key = section.length > 1 ? null : keyOfSlug(section[0] ?? "");
  if (!key) notFound();
  if (!canOpen(me.role, key)) redirect("/admin/destinations"); // an editor asking for an admin-only section
  return <AdminDashboard role={me.role} initial={await loadCatalogFresh()} />;
}
