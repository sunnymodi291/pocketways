/** Browser side of web push: ask permission, subscribe this device, tell the server. */
export const pushSupported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const bytes = (s: string) => {
  const raw = atob((s + "=".repeat((4 - (s.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

const registration = async () => (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));

/** The subscription this device already has, if any. */
export async function currentSub() {
  if (!pushSupported()) return null;
  try { return await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() ?? null; } catch { return null; }
}

/** Is the server set up to send notifications at all. */
export const pushAvailable = () => fetch("/api/push/key", { cache: "no-store" }).then((r) => r.ok).catch(() => false);

export type PushResult = "on" | "denied" | "unsupported" | "unavailable" | "failed";

/** Asks permission (must come from a tap), subscribes this device and saves it on the server. */
export async function enablePush(): Promise<PushResult> {
  if (!pushSupported()) return "unsupported";
  try {
    const k = await fetch("/api/push/key", { cache: "no-store" });
    if (!k.ok) return "unavailable";
    const { key } = (await k.json()) as { key: string };
    if ((await Notification.requestPermission()) !== "granted") return "denied";
    const reg = await registration();
    await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }));
    const r = await fetch("/api/push/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sub: sub.toJSON() }) });
    return r.ok ? "on" : "failed";
  } catch { return "failed"; }
}

export async function disablePush() {
  const sub = await currentSub();
  if (!sub) return;
  await fetch("/api/push/subscribe", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
  await sub.unsubscribe().catch(() => {});
}

/** Sends one test notification to this device. */
export async function testPush(): Promise<"sent" | "gone" | "failed"> {
  const sub = await currentSub();
  if (!sub) return "failed";
  const r = await fetch("/api/push/test", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => null);
  return r?.ok ? "sent" : r?.status === 410 ? "gone" : "failed";
}

/** Tell the server the app was installed: it greets this device (if notifications are on) and notifies the admins. */
export async function announceInstall() {
  const sub = await currentSub();
  await fetch("/api/push/installed", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub?.endpoint }) }).catch(() => {});
}
