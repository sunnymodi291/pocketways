import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { SharedPackView } from "@/components/shared-pack";
import { PACK_ID } from "@/lib/pack-share";

export const dynamic = "force-dynamic";

// Lists are for signed-in people, so nothing about one is shown to anyone else.
export const metadata: Metadata = { title: "Packing list", description: "A packing list you tick off together.", robots: { index: false } };

export default async function PackPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await auth())?.user?.id) redirect(PACK_ID.test(id) ? `/?next=${encodeURIComponent(`/pack/${id}`)}` : "/");
  return <SharedPackView id={id} />;
}
