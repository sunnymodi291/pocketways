import { describe, expect, it } from "vitest";
import { classify, cleanSource, deviceOf, sourceName } from "@/lib/source";

const self = "pocketways.app";

describe("where a visit came from", () => {
  it("is direct with no referrer or from our own pages", () => {
    expect(classify({ self })).toBe("direct");
    expect(classify({ referrer: "", self })).toBe("direct");
    expect(classify({ referrer: "https://pocketways.app/guides/goa", self })).toBe("direct");
    expect(classify({ referrer: "https://www.pocketways.app/", self })).toBe("direct");
  });

  it("names the well-known sites", () => {
    expect(classify({ referrer: "https://www.google.co.in/", self })).toBe("google");
    expect(classify({ referrer: "https://l.instagram.com/?u=x", self })).toBe("instagram");
    expect(classify({ referrer: "https://t.co/abc", self })).toBe("twitter");
    expect(classify({ referrer: "https://wa.me/", self })).toBe("whatsapp");
  });

  it("uses the host for any other site, and your own tag first", () => {
    expect(classify({ referrer: "https://blog.example.com/post", self })).toBe("blog.example.com");
    expect(classify({ ref: "Newsletter Dec!", referrer: "https://www.google.com", self })).toBe("newsletterdec");
    expect(classify({ referrer: "not a url", self })).toBe("direct");
  });

  it("keeps sources short and safe, and has readable names", () => {
    expect(cleanSource("A b/c<script>")).toBe("abcscript");
    expect(cleanSource("x".repeat(100))).toHaveLength(30);
    expect(sourceName("google")).toBe("Google");
    expect(sourceName("blog.example.com")).toBe("blog.example.com");
  });
});

describe("kind of screen", () => {
  it("is worked out from the width only", () => {
    expect(deviceOf(390)).toBe("mobile");
    expect(deviceOf(768)).toBe("tablet");
    expect(deviceOf(1440)).toBe("desktop");
    expect(deviceOf(639)).toBe("mobile");
    expect(deviceOf(1024)).toBe("desktop");
  });
});
