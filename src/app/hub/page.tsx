import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { HubList } from "@/components/hub-list";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Group trips", description: "Plan a trip with friends: vote on where and when, pack and split costs in one place.", robots: { index: false } };

export default async function HubsPage() {
  if (!(await auth())?.user?.id) redirect("/?next=%2Fhub");
  return <HubList />;
}
