import { z } from "zod";
import type { Destination, Origin, Vibe } from "./types";

const text = (max: number) => z.string().trim().min(1).max(max);
const list = (max: number, item = 400) => z.array(z.string().trim().min(1).max(item)).max(max);
const months = z.array(z.number().int().min(1).max(12)).max(12);
const iata = z.string().regex(/^[A-Z]{3}$/, "airport code: three capital letters");
const km = z.number().min(0).max(20000).nullable();

/** The shape of one destination. Used when reading rows from the database and when saving from the admin page. */
export const destinationSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,32}$/, "id: lowercase letters, numbers and dashes"),
  name: text(80),
  state: text(80),
  country: text(60).optional(),
  intl: z.boolean().optional(),
  emoji: text(8),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  tags: list(20, 40),
  for: z.array(z.enum(["friends", "couple", "family", "solo"])).max(4),
  clim: z.enum(["beach", "desert", "gulf", "high", "hill", "plain", "trop"]),
  best: months,
  avoid: months,
  visa: text(200).optional(),
  visaEasy: z.boolean().optional(),
  stay: z.number().min(0).max(1_000_000),
  food: z.number().min(0).max(100_000),
  local: z.number().min(0).max(100_000),
  act: z.number().min(0).max(100_000),
  rail: km,
  air: km,
  modes: z.array(z.enum(["flight", "train", "bus", "car"])).max(4).optional(),
  iata: iata.optional(),
  rating: z.number().min(0).max(5),
  easy: z.boolean().optional(),
  kids: z.boolean().optional(),
  noKids: z.boolean().optional(),
  nopass: z.boolean().optional(),
  offbeat: z.boolean().optional(),
  desc: text(1000),
  hl: list(40),
  eat: list(40),
  tips: list(40),
  skip: list(40),
  near: z.string().trim().max(200),
});

export const parseDestination = (v: unknown): Destination | null => {
  const r = destinationSchema.safeParse(v);
  return r.success ? (r.data as Destination) : null;
};
/** A home city people can start from. */
export const originSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,32}$/, "id: lowercase letters, numbers and dashes"),
  name: text(60),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  iata: iata.optional(),
});

/** A trip vibe shown as a filter chip. */
export const vibeSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,32}$/, "id: lowercase letters, numbers and dashes"),
  label: text(40),
  icon: text(8),
});

export const parseOrigin = (v: unknown): Origin | null => {
  const r = originSchema.safeParse(v);
  return r.success ? (r.data as Origin) : null;
};
export const parseVibe = (v: unknown): Vibe | null => {
  const r = vibeSchema.safeParse(v);
  return r.success ? (r.data as Vibe) : null;
};
