import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { HubNew } from "@/components/hub-new";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Start a group trip", robots: { index: false } };

export default async function NewHubPage({ searchParams }: { searchParams: Promise<{ [k: string]: string | string[] | undefined }> }) {
  const q = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  if (!(await auth())?.user?.id) redirect("/?next=" + encodeURIComponent("/hub/new" + (one(q.dates) ? `?dates=${encodeURIComponent(one(q.dates))}&from=${encodeURIComponent(one(q.from))}` : "")));
  return <HubNew from={one(q.from)} dates={one(q.dates)} />;
}
