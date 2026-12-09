import { getDb } from "@/db";
import { siteSettings } from "@/db/schema";
import { checkSetting, defaultSettings, labelOfFeature, type EmailKind, type FeatureKey, type LimitKey, type PushKind, type SettingKey, type Settings } from "./settings-defs";

export * from "./settings-defs";

/**
 * Admin settings, read from the database and remembered for a few seconds so a busy page does not ask every time.
 * If the database cannot be read, the defaults apply (everything on, no maintenance), so a hiccup never silently
 * switches things off or locks visitors out.
 */
const TTL = 10_000;
const g = globalThis as unknown as { __twsettings?: { at: number; v: Settings } };

export async function getSettings(): Promise<Settings> {
  const hit = g.__twsettings;
  if (hit && Date.now() - hit.at < TTL) return hit.v;
  const v = defaultSettings() as Record<string, boolean | number | string>;
  try {
    const db = await getDb();
    for (const r of await db.select().from(siteSettings)) {
      const c = checkSetting(r.key, r.value);
      if (c.ok) v[r.key] = c.value; // a stored value that no longer fits its rules is ignored
    }
  } catch {
    return v as Settings; // not cached, so the next call tries again
  }
  g.__twsettings = { at: Date.now(), v: v as Settings };
  return v as Settings;
}

/** Saves some settings and makes this server see them straight away (others see them within a few seconds). */
export async function saveSettings(patch: Partial<Record<SettingKey, boolean | number | string>>, by: string | null): Promise<Settings> {
  const db = await getDb();
  const now = Math.floor(Date.now() / 1000);
  for (const [key, raw] of Object.entries(patch)) {
    const c = checkSetting(key, raw);
    if (!c.ok) continue;
    await db.insert(siteSettings).values({ key, value: c.value, updated: now, updatedBy: by }).onConflictDoUpdate({ target: siteSettings.key, set: { value: c.value, updated: now, updatedBy: by } });
  }
  g.__twsettings = undefined;
  return getSettings();
}

/** Whether this kind of email may go out: the master switch and its own switch must both be on. */
export async function emailOn(kind: EmailKind): Promise<boolean> {
  const s = await getSettings();
  return s["email.all"] && s[`email.${kind}`];
}

/** Whether this kind of notification may go out: the master switch and its own switch must both be on. */
export async function pushOn(kind: PushKind): Promise<boolean> {
  const s = await getSettings();
  return s["push.all"] && s[`push.${kind}`];
}

export async function featureOn(f: FeatureKey): Promise<boolean> {
  return (await getSettings())[`feature.${f}`];
}

/** The answer an API gives when a feature is switched off; null when it is on. */
export async function featureOff(f: FeatureKey): Promise<{ status: number; error: string } | null> {
  return (await featureOn(f)) ? null : { status: 503, error: `${labelOfFeature(f)} is switched off for now` };
}

/** One of the limits the admin can change. */
export async function limit(k: LimitKey): Promise<number> {
  return (await getSettings())[`limit.${k}`];
}
