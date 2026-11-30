import type { Metadata } from "next";
import { LongWeekends } from "@/components/long-weekends";

export const metadata: Metadata = {
  title: "Long weekend planner for India",
  description: "Upcoming long weekends and holiday breaks, and the trips that fit each one from your city and budget.",
  alternates: { canonical: "/long-weekends" },
};

export default function Page() {
  return <LongWeekends />;
}