/* Pocketways service worker: lets the app open without a connection.
 *  - Pages: network first, falling back to the last copy, then to /offline.html (your saved trips).
 *  - Static files (/_next/static, icons): cache first, they never change under the same URL.
 *  - Next's page data for in-app navigation: network only. A saved copy from an older deploy points at code that
 *    no longer exists and crashes the page; without a connection Next loads the whole page instead.
 *  - Everything else on this site: stale while revalidate.
 *  - Never cached: /api, sign-in, account, admin and poll pages (private or always fresh).
 */
const VERSION = "pw-v5";
// On a developer machine the app files change all the time under the same names, so never serve them from a cache there.
const DEV = ["localhost", "127.0.0.1", "[::1]"].includes(self.location.hostname);
const OFFLINE_URL = "/offline.html";
const SKIP = [/^\/api\//, /^\/signin/, /^\/account/, /^\/admin/, /^\/poll\//, /^\/split\//, /^\/pack\//, /^\/sw\.js$/];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll([OFFLINE_URL, "/icons/icon-192.png"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

const put = (req, res) => {
  if (res && res.ok && res.type === "basic") {
    const copy = res.clone();
    caches.open(VERSION).then((c) => c.put(req, copy));
  }
  return res;
};

self.addEventListener("fetch", (event) => {
  if (DEV) return;
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (SKIP.some((re) => re.test(url.pathname))) return;
  if (req.headers.get("RSC") || url.searchParams.has("_rsc")) return;

  // page loads
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).then((res) => put(req, res)).catch(async () => (await caches.match(req)) || (await caches.match(OFFLINE_URL))),
    );
    return;
  }

  // files that never change under the same URL
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => put(req, res))));
    return;
  }

  // the rest: show the copy we have, refresh it in the background
  event.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req).then((res) => put(req, res)).catch(() => hit);
      return hit || net;
    }),
  );
});

/* Web push: show the notification, and open the app when it is tapped. */
self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { title: "Pocketways", body: event.data ? event.data.text() : "" }; }
  event.waitUntil(self.registration.showNotification(d.title || "Pocketways", {
    body: d.body || "",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: d.tag || undefined,
    data: { url: d.url || "/", lid: d.lid || 0 },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const lid = event.notification.data && event.notification.data.lid;
  // tell the server it was tapped, so the admin history can count it
  if (lid) event.waitUntil(fetch("/api/push/opened", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: lid }), keepalive: true }).catch(() => {}));
  const url = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) if (c.url === url && "focus" in c) return c.focus();
    return self.clients.openWindow(url);
  }));
});
