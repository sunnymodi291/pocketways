import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { SplitView } from "@/components/split-view";
import { SPLIT_ID } from "@/lib/split";
import { groupTitleOf } from "@/lib/split-server";

export const dynamic = "force-dynamic";

// Sheets are for signed-in people, so nothing about one (not even its title) is shown to anyone else.
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  let title = "Split costs";
  if (SPLIT_ID.test(id) && (await auth())?.user?.id) {
    try {
      title = (await groupTitleOf(id)) ?? title;
    } catch {
      /* unknown sheet: keep the generic title */
    }
  }
  return { title, description: "Shared expenses for a group trip.", robots: { index: false } };
}

export default async function SplitGroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await auth())?.user?.id) redirect(SPLIT_ID.test(id) ? `/?next=${encodeURIComponent(`/split/${id}`)}` : "/");
  return <SplitView id={id} />;
}
