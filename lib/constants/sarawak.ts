export interface SarawakDivision {
  id: string;
  name: string;
}

export interface SarawakTown {
  id: string;
  name: string;
  divisionId: string;
  lat: number;
  lng: number;
}

// Exact Sarawak map bounding box from mobile app (0.6°N–5.2°N, 109.4°E–115.8°E)
export const SARAWAK_BOUNDS = {
  minLat: 0.6,
  maxLat: 5.2,
  minLng: 109.4,
  maxLng: 115.8,
  centerLat: 2.55,
  centerLng: 112.5,
} as const;

export const SARAWAK_DIVISIONS: SarawakDivision[] = [
  { id: "kuching", name: "Kuching" },
  { id: "samarahan", name: "Samarahan" },
  { id: "serian", name: "Serian" },
  { id: "sri-aman", name: "Sri Aman" },
  { id: "betong", name: "Betong" },
  { id: "sarikei", name: "Sarikei" },
  { id: "sibu", name: "Sibu" },
  { id: "mukah", name: "Mukah" },
  { id: "kapit", name: "Kapit" },
  { id: "bintulu", name: "Bintulu" },
  { id: "miri", name: "Miri" },
  { id: "limbang", name: "Limbang" },
];

// Exact fixed list of 22 Sarawak towns mapped to their divisions
export const SARAWAK_TOWNS: SarawakTown[] = [
  // Kuching Division (5)
  { id: "teluk-melano", name: "Teluk Melano", divisionId: "kuching", lat: 2.0085, lng: 109.6435 },
  { id: "sematan", name: "Sematan", divisionId: "kuching", lat: 1.8056, lng: 109.775 },
  { id: "lundu", name: "Lundu", divisionId: "kuching", lat: 1.6667, lng: 109.85 },
  { id: "bau", name: "Bau", divisionId: "kuching", lat: 1.4167, lng: 110.15 },
  { id: "kuching", name: "Kuching", divisionId: "kuching", lat: 1.5533, lng: 110.3592 },
  // Serian Division (1)
  { id: "serian", name: "Serian", divisionId: "serian", lat: 1.1667, lng: 110.5667 },
  // Sri Aman Division (1)
  { id: "sri-aman", name: "Sri Aman", divisionId: "sri-aman", lat: 1.2376, lng: 111.4621 },
  // Betong Division (2)
  { id: "betong", name: "Betong", divisionId: "betong", lat: 1.4119, lng: 111.5273 },
  { id: "kabong", name: "Kabong", divisionId: "betong", lat: 1.8051, lng: 111.1235 },
  // Sarikei Division (1)
  { id: "sarikei", name: "Sarikei", divisionId: "sarikei", lat: 2.1277, lng: 111.5218 },
  // Sibu Division (2)
  { id: "sibu", name: "Sibu", divisionId: "sibu", lat: 2.2873, lng: 111.8305 },
  { id: "kanowit", name: "Kanowit", divisionId: "sibu", lat: 2.0986, lng: 112.1506 },
  // Mukah Division (2)
  { id: "mukah", name: "Mukah", divisionId: "mukah", lat: 2.8981, lng: 112.0914 },
  { id: "dalat", name: "Dalat", divisionId: "mukah", lat: 2.7408, lng: 111.9372 },
  // Kapit Division (2)
  { id: "kapit", name: "Kapit", divisionId: "kapit", lat: 2.0167, lng: 112.9333 },
  { id: "belaga", name: "Belaga", divisionId: "kapit", lat: 2.7031, lng: 113.7803 },
  // Bintulu Division (2)
  { id: "bintulu", name: "Bintulu", divisionId: "bintulu", lat: 3.1713, lng: 113.0419 },
  { id: "tatau", name: "Tatau", divisionId: "bintulu", lat: 2.8819, lng: 112.8586 },
  // Miri Division (2)
  { id: "miri", name: "Miri", divisionId: "miri", lat: 4.3995, lng: 113.9914 },
  { id: "marudi", name: "Marudi", divisionId: "miri", lat: 4.1833, lng: 114.3167 },
  // Limbang Division (2)
  { id: "limbang", name: "Limbang", divisionId: "limbang", lat: 4.7501, lng: 115.0085 },
  { id: "lawas", name: "Lawas", divisionId: "limbang", lat: 4.8604, lng: 115.409 },
];

// Additional regional park sub-localities present in legacy public.places rows
export const LEGACY_PARK_TOWNS: SarawakTown[] = [
  { id: "bako", name: "Bako (Kuching)", divisionId: "kuching", lat: 1.7167, lng: 110.4667 },
  { id: "kota-samarahan", name: "Kota Samarahan", divisionId: "samarahan", lat: 1.4596, lng: 110.4989 },
  { id: "mulu", name: "Mulu (Miri)", divisionId: "miri", lat: 4.0414, lng: 114.8124 },
  { id: "niah", name: "Niah (Miri)", divisionId: "miri", lat: 3.8167, lng: 113.7667 },
];

export const TOWN_MAP = new Map(SARAWAK_TOWNS.map((t) => [t.id, t]));
export const ALL_KNOWN_TOWN_MAP = new Map(
  [...SARAWAK_TOWNS, ...LEGACY_PARK_TOWNS].map((t) => [t.id, t])
);
export const DIVISION_MAP = new Map(SARAWAK_DIVISIONS.map((d) => [d.id, d]));

export const PLACE_KINDS = [
  { value: "listing", label: "Listing" },
  { value: "city_landmark", label: "City Landmark" },
  { value: "regional_landmark", label: "Regional Landmark" },
] as const;

export type PlaceKind = (typeof PLACE_KINDS)[number]["value"];

export const PLACE_CATEGORIES = [
  { value: "nature", label: "Nature" },
  { value: "food", label: "Food" },
  { value: "coast", label: "Coast" },
  { value: "stays", label: "Stays" },
  { value: "culture", label: "Culture" },
  { value: "events", label: "Events" },
] as const;

export type PlaceCategory = (typeof PLACE_CATEGORIES)[number]["value"];

export const REGIONAL_LANDMARK_KINDS = [
  { value: "national-park", camel: "nationalPark", label: "National Park", artSlug: "national-park" },
  { value: "waterfall", camel: "waterfall", label: "Waterfall", artSlug: "waterfall" },
  { value: "cave", camel: "cave", label: "Cave", artSlug: "cave" },
  { value: "lake", camel: "lake", label: "Lake", artSlug: "lake" },
  { value: "night-market", camel: "nightMarket", label: "Night Market", artSlug: "night-market" },
  { value: "rock-maze", camel: "rockMaze", label: "Rock Maze", artSlug: "rock-maze" },
  { value: "eco-park", camel: "ecoPark", label: "Eco Park", artSlug: "eco-park" },
  { value: "hot-spring", camel: "hotSpring", label: "Hot Spring", artSlug: "hot-spring" },
  { value: "bidayuh-baruk", camel: "heritageCentre", label: "Bidayuh Baruk / Heritage", artSlug: "bidayuh-baruk" },
] as const;

export const STAMP_METHODS = [
  { value: "arrival", label: "Arrival (GPS Check-in)" },
  { value: "photo", label: "Photo Verification" },
] as const;

export type StampMethod = (typeof STAMP_METHODS)[number]["value"];

// Exact 9 supported icon_name keys from PassportBadge.iconFromName in Flutter app
export const SUPPORTED_STAMP_ICONS = [
  { value: "waves", label: "Waves / Shoreline" },
  { value: "cabin_outlined", label: "Cabin / Slow Stay" },
  { value: "ramen_dining", label: "Ramen / Noodles" },
  { value: "water_drop_outlined", label: "Water Drop / Waterfall" },
  { value: "water_outlined", label: "River / Waterfront" },
  { value: "air", label: "Air / Breeze & Kites" },
  { value: "beach_access_outlined", label: "Beach Access / Coast" },
  { value: "local_dining", label: "Local Dining / Food Fair" },
  { value: "auto_awesome_outlined", label: "Auto Awesome (Default)" },
] as const;

export const SUPPORTED_STAMP_ICON_SET = new Set<string>(
  SUPPORTED_STAMP_ICONS.map((i) => i.value)
);

// Pre-defined Sarawak avatar presets (lib/ui/core/widgets/user_avatar.dart)
export const AVATAR_PRESETS = [
  { id: "hornbill", token: "preset:hornbill", label: "Hornbill", bgHex: "#F9D7A3", src: "/avatars/hornbill.svg" },
  { id: "bear", token: "preset:bear", label: "Sun Bear", bgHex: "#F6C4B3", src: "/avatars/bear.svg" },
  { id: "cat", token: "preset:cat", label: "Kuching Cat", bgHex: "#B8D8CE", src: "/avatars/cat.svg" },
  { id: "bird", token: "preset:bird", label: "Borneo Bird", bgHex: "#C1D8EF", src: "/avatars/bird.svg" },
] as const;

export type AvatarPresetId = (typeof AVATAR_PRESETS)[number]["id"];

// Seeded sample personas
export const SEEDED_PERSONA_IDS = new Set(["iman", "nadia", "lucas", "maya"]);

// Trip colors from mobile itineraries
export const TRIP_COLORS: Record<string, { light: string; dark: string; label: string }> = {
  coral: { light: "#BF450F", dark: "#FFA172", label: "Coral" },
  rose: { light: "#CF124B", dark: "#FF87AA", label: "Rose" },
  violet: { light: "#7442BD", dark: "#C4ABFF", label: "Violet" },
  blue: { light: "#3652D3", dark: "#96BCFF", label: "Blue" },
  teal: { light: "#00776D", dark: "#6ADDCE", label: "Teal" },
  green: { light: "#477435", dark: "#A9D88E", label: "Green" },
};

export function isWithinSarawakBounds(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= SARAWAK_BOUNDS.minLat &&
    lat <= SARAWAK_BOUNDS.maxLat &&
    lng >= SARAWAK_BOUNDS.minLng &&
    lng <= SARAWAK_BOUNDS.maxLng
  );
}

export function isValidSlug(id: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id);
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
