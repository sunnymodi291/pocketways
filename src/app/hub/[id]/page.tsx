import type { Metadata } from "next";
import { HubView } from "@/components/hub-view";

export const dynamic = "force-dynamic";

// Anyone with the link can open a hub (friends vote without an account), but it is never indexed.
export const metadata: Metadata = { title: "Group trip", description: "Plan a trip together: vote on where and when, then pack and split costs in one place.", robots: { index: false } };

export default async function HubPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <HubView id={id} />;
}
