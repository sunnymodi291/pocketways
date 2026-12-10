export type DeviceKind = "phone" | "tablet" | "computer" | "unknown";

/** A short, readable label for a device from its user-agent text, and which push service its address belongs to. No libraries. */
export function describeAgent(ua: string | null | undefined) {
  const s = ua ?? "";
  const browser = /Edg\//.test(s) ? "Edge" : /SamsungBrowser/.test(s) ? "Samsung Internet" : /OPR\/|Opera/.test(s) ? "Opera" : /Firefox\//.test(s) ? "Firefox" : /Chrome\/|CriOS/.test(s) ? "Chrome" : /Safari\//.test(s) ? "Safari" : "";
  const os = /Android/.test(s) ? "Android" : /iPhone|iPad|iPod/.test(s) ? "iOS" : /Windows/.test(s) ? "Windows" : /Mac OS X|Macintosh/.test(s) ? "macOS" : /CrOS/.test(s) ? "ChromeOS" : /Linux/.test(s) ? "Linux" : "";
  const tablet = /iPad/.test(s) || (/Android/.test(s) && !/Mobile/.test(s));
  const phone = !tablet && (os === "Android" || os === "iOS");
  const kind: DeviceKind = !s ? "unknown" : tablet ? "tablet" : phone ? "phone" : os ? "computer" : "unknown";
  return { browser, os, phone, kind, label: [browser, os].filter(Boolean).join(" on ") || "Unknown device" };
}

/** What the push service tells us about the browser, used when the device has not reported its own details yet. */
export const guessFromService = (service: string) => (service === "Google" ? "Chrome or Edge (older device)" : service === "Mozilla" ? "Firefox (older device)" : service === "Apple" ? "Safari (older device)" : "Older device");

export const serviceOf = (endpoint: string) => {
  try {
    const h = new URL(endpoint).hostname;
    return /fcm\.googleapis|googleapis/.test(h) ? "Google" : /mozilla|push\.services/.test(h) ? "Mozilla" : /apple/.test(h) ? "Apple" : /windows|notify\.windows/.test(h) ? "Microsoft" : h;
  } catch { return "Unknown"; }
};
