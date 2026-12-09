import { describe, expect, it } from "vitest";
import { isBot } from "@/lib/bots";

describe("bot filter", () => {
  it("treats crawlers, previews and scripts as bots", () => {
    for (const ua of ["Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "WhatsApp/2.23", "curl/8.1.2", "python-requests/2.31", "Mozilla/5.0 HeadlessChrome/120", "Lighthouse", "facebookexternalhit/1.1"]) expect(isBot(ua)).toBe(true);
  });
  it("treats a missing user agent as a bot", () => {
    expect(isBot(null)).toBe(true);
    expect(isBot("")).toBe(true);
  });
  it("lets real browsers through", () => {
    for (const ua of ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"]) expect(isBot(ua)).toBe(false);
  });
});
