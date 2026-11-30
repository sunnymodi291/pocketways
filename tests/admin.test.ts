import { afterEach, describe, expect, it } from "vitest";
import { isAdminEmail } from "@/lib/admin-emails";
import { BLANK, FIELDS, fromForm, toForm, type Item } from "@/components/admin/fields";
import { destinationSchema, originSchema, vibeSchema } from "@/lib/destination-schema";
import { TEST_DESTINATIONS, TEST_ORIGINS, TEST_VIBES } from "./fixtures/destinations";

describe("admin access", () => {
  const old = process.env.ADMIN_EMAILS;
  afterEach(() => { process.env.ADMIN_EMAILS = old; });

  it("only listed emails are admins, ignoring case and spaces", () => {
    process.env.ADMIN_EMAILS = " Boss@Example.com , second@example.com ";
    expect(isAdminEmail("boss@example.com")).toBe(true);
    expect(isAdminEmail("SECOND@example.com")).toBe(true);
    expect(isAdminEmail("other@example.com")).toBe(false);
  });
  it("nobody is an admin when the list is empty or the email is missing", () => {
    process.env.ADMIN_EMAILS = "";
    expect(isAdminEmail("boss@example.com")).toBe(false);
    process.env.ADMIN_EMAILS = "boss@example.com";
    expect(isAdminEmail(undefined)).toBe(false);
    expect(isAdminEmail("")).toBe(false);
  });
});

describe("admin form", () => {
  it("an item survives form and back, and still passes the schema", () => {
    for (const d of TEST_DESTINATIONS) {
      const back = fromForm("destination", toForm("destination", d as unknown as Item));
      expect(destinationSchema.safeParse(back).success, d.id).toBe(true);
      expect(back).toMatchObject({ id: d.id, name: d.name, stay: d.stay, rating: d.rating, rail: d.rail, air: d.air });
    }
    for (const o of TEST_ORIGINS) expect(originSchema.safeParse(fromForm("origin", toForm("origin", o as unknown as Item))).success, o.id).toBe(true);
    for (const v of TEST_VIBES) expect(vibeSchema.safeParse(fromForm("vibe", toForm("vibe", v as unknown as Item))).success, v.id).toBe(true);
  });
  it("empty optional fields are left out, and an empty distance means not possible", () => {
    const f = toForm("destination", BLANK.destination);
    const item = fromForm("destination", { ...f, id: "x-place", name: "X", state: "S", lat: "10", lng: "20", stay: "1", food: "1", local: "1", act: "1", desc: "d" });
    expect("country" in item).toBe(false);
    expect("visa" in item).toBe(false);
    expect(item.rail).toBeNull();
    expect(destinationSchema.safeParse(item).success).toBe(true);
  });
  it("every form field exists in the schema", () => {
    const keys = new Set(Object.keys(destinationSchema.shape));
    for (const f of FIELDS.destination) expect(keys.has(f.key), f.key).toBe(true);
  });
});