import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SharedTripView } from "@/components/shared-trip-view";
import { loadSharedTrip } from "@/lib/shared-trip";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const t = await loadSharedTrip(id);
  if (!t) return { title: "Trip not found", robots: { index: false } };
  const title = `${t.destName} in ${t.days} days from ${t.fromName}`;
  const description = `A ${t.days}-day ${t.destName} plan from ${t.fromName}, about ₹${t.perPerson.toLocaleString("en-IN")} per person. Open it and make it yours.`;
  // shared plans are for sharing, not for search results
  return { title, description, robots: { index: false, follow: false }, openGraph: { title, description, type: "article" } };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const trip = await loadSharedTrip(id);
  if (!trip) notFound();
  return <SharedTripView trip={trip} />;
}