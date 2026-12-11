import type { Destination } from "./types";

/** Plain words for an Open-Meteo weather code. */
export function wmoWord(code: number): string {
  if (code === 0) return "clear";
  if (code <= 2) return "partly cloudy";
  if (code === 3) return "overcast";
  if (code === 45 || code === 48) return "fog";
  if (code >= 51 && code <= 67) return "rain";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 80 && code <= 82) return "showers";
  if (code >= 95) return "thunderstorm";
  return "cloudy";
}

interface Daily { time?: string[]; weather_code?: number[]; temperature_2m_max?: number[]; temperature_2m_min?: number[]; precipitation_probability_max?: number[] }

/** Turns Open-Meteo's daily data into short lines the assistant can quote, one per day. */
export function forecastLines(d: Daily | undefined, days = 7): string[] {
  if (!d?.time?.length) return [];
  return d.time.slice(0, days).map((date, i) => {
    const day = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(date + "T00:00:00Z"));
    return `${day}: ${wmoWord(Number(d.weather_code?.[i] ?? 0))}, ${Math.round(Number(d.temperature_2m_min?.[i]))} to ${Math.round(Number(d.temperature_2m_max?.[i]))}°C, rain chance ${Math.round(Number(d.precipitation_probability_max?.[i] ?? 0))}%`;
  });
}

/** The real forecast for the next week at a place (Open-Meteo, free, cached for an hour). Empty if it can't be fetched, so the chat still answers. */
export async function liveForecast(p: Destination): Promise<string> {
  try {
    const url = "https://api.open-meteo.com/v1/forecast?" + new URLSearchParams({
      latitude: p.lat.toFixed(2), longitude: p.lng.toFixed(2), timezone: "auto", forecast_days: "7",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    });
    const r = await fetch(url, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(3500) });
    if (!r.ok) return "";
    const lines = forecastLines(((await r.json()) as { daily?: Daily }).daily);
    return lines.length ? `Live forecast for ${p.name}, next ${lines.length} days (Open-Meteo):\n${lines.join("\n")}` : "";
  } catch { return ""; }
}
