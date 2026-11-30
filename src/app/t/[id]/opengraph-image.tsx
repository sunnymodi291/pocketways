import { ImageResponse } from "next/og";
import { loadSharedTrip } from "@/lib/shared-trip";

export const alt = "A trip plan on Pocketways";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await loadSharedTrip(id);
  const title = t ? t.destName : "Trip plan";
  const sub = t ? `${t.days} days from ${t.fromName}` : "Pocketways";
  const price = t ? `₹${t.perPerson.toLocaleString("en-IN")} per person` : "";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "linear-gradient(135deg,#1c1c1c 0%,#2a1a12 100%)", color: "#fff" }}>
        <div style={{ display: "flex", fontSize: 34, color: "#f3652f", fontWeight: 700 }}>Pocketways</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 108, fontWeight: 700, lineHeight: 1.02 }}>{title}</div>
          <div style={{ display: "flex", fontSize: 42, marginTop: 18, color: "#f3a27f" }}>{sub}</div>
          {price && <div style={{ display: "flex", fontSize: 56, marginTop: 28, fontWeight: 700 }}>{price}</div>}
        </div>
        <div style={{ display: "flex", fontSize: 26, color: "#9a9288" }}>Day-by-day plan · Veg and non-veg meals · Editable</div>
      </div>
    ),
    size,
  );
}