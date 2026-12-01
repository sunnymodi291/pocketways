import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { SplitList } from "@/components/split-list";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Split costs", description: "Keep track of who paid what on a group trip and settle up in the fewest payments.", robots: { index: false } };

export default async function SplitPage() {
  // Not signed in: back to the homepage, which asks them to sign in.
  if (!(await auth())?.user?.id) redirect("/");
  return <SplitList />;
}
