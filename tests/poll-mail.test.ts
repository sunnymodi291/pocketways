import { describe, expect, it } from "vitest";
import { tally } from "@/lib/poll-mail";
import { DESTINATIONS, ORIGINS } from "@/lib/catalog-store";

const a = { id: DESTINATIONS[0].id, from: ORIGINS[0].id, days: 4 };
const b = { id: DESTINATIONS[1].id, from: ORIGINS[0].id, days: 5 };
const key = (o: typeof a) => `${o.id}|${o.from}|${o.days}`;

describe("poll results", () => {
  it("picks the trip with the most votes", () => {
    const t = tally([a, b], [[key(a)], [key(a)], [key(b)]]);
    expect(t.winners.map((w) => w.key)).toEqual([key(a)]);
    expect(t.rows[0].votes).toBe(2);
    expect(t.voters).toBe(3);
  });
  it("reports a tie with every tied trip", () => {
    const t = tally([a, b], [[key(a)], [key(b)]]);
    expect(t.winners).toHaveLength(2);
  });
  it("counts a voter once per trip and ignores unknown picks and withdrawn votes", () => {
    const t = tally([a, b], [[key(a), key(a), "nope|x|1"], []]);
    expect(t.rows.find((r) => r.key === key(a))?.votes).toBe(1);
    expect(t.voters).toBe(1);
  });
  it("has no winner when nobody voted", () => {
    expect(tally([a, b], []).winners).toEqual([]);
  });
});
