import type { Metadata } from "next";
import { GuideIndex } from "@/components/guides";
import { ensureCatalog } from "@/lib/catalog-server";

export async function generateMetadata(): Promise<Metadata> {
  const n = (await ensureCatalog()).destinations.length;
  return {
    title: "Travel guides: budget trip plans for India & abroad",
    description: `Honest trip costs, itineraries, best months, what to eat and what to skip for ${n} destinations.`,
  };
}

export default function Page() {
  return <GuideIndex />;
}