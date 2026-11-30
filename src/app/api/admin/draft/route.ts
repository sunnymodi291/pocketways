import { z } from "zod";
import { adminId } from "@/lib/admin";
import { aiConfigured } from "@/lib/ai";
import { draftDestination } from "@/lib/ai-draft";
import { ensureCatalog } from "@/lib/catalog-server";
import { fail, ok } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 40;

const body = z.object({
  name: z.string().trim().min(1).max(80),
  state: z.string().trim().max(80).optional(),
  country: z.string().trim().max(60).optional(),
  intl: z.boolean().default(false),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

/** Writes the guide content (description, sights, food, tips) and cost estimates for a destination with AI. Admins only. */
export async function POST(req: Request) {
  if (!(await adminId())) return fail(404, "not found");
  if (!aiConfigured()) return fail(503, "AI is not set up. Add GROQ_API_KEY to turn on automatic guides.");
  let parsed;
  try { parsed = body.safeParse(await req.json()); } catch { return fail(400, "bad json"); }
  if (!parsed.success) return fail(400, "bad data");
  const cat = await ensureCatalog();
  const draft = await draftDestination(parsed.data, {
    vibeIds: cat.vibes.map((v) => v.id),
    example: cat.destinations.find((d) => !d.intl && d.hl.length >= 6) ?? cat.destinations[0],
  });
  if (!draft) return fail(502, "The AI did not answer. Try again in a moment.");
  return ok(draft);
}