export interface DecodedTripLink {
  name: string;
  color?: string;
  days: number;
  start?: string;
  end?: string;
  areas?: string[];
  stops: { listingId: string; day: number | null; arrivalMinutes: number | null; note: string }[];
}

const PREFIX = "trippii://open/itinerary/v1/";

/** Decodes social_posts.itinerary deep links (trippii://open/itinerary/v1/<base64url-json>). */
export function decodeTripLink(link?: string | null): DecodedTripLink | null {
  if (!link || !link.startsWith(PREFIX)) return null;
  try {
    let b64 = link.slice(PREFIX.length).replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const json = typeof atob === "function"
      ? decodeURIComponent(
          Array.from(atob(b64))
            .map((c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0"))
            .join("")
        )
      : Buffer.from(b64, "base64").toString("utf-8");
    const raw = JSON.parse(json);
    return {
      name: String(raw.name ?? "Trip"),
      color: raw.color,
      days: Number(raw.days ?? 1),
      start: raw.start,
      end: raw.end,
      areas: raw.areas,
      stops: (raw.stops ?? []).map((s: unknown[]) => ({
        listingId: String(s[0]),
        day: s[1] === null || s[1] === undefined ? null : Number(s[1]),
        arrivalMinutes: s[2] === null || s[2] === undefined ? null : Number(s[2]),
        note: String(s[3] ?? ""),
      })),
    };
  } catch {
    return null;
  }
}

export function formatMinutes(min?: number | null): string {
  if (min === null || min === undefined) return "";
  const h = String(Math.floor(min / 60)).padStart(2, "0");
  const m = String(min % 60).padStart(2, "0");
  return `${h}:${m}`;
}
