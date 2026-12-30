import { NextResponse } from "next/server";
import { verifyAdminRequest, handleApiError } from "@/lib/auth/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  ALL_KNOWN_TOWN_MAP,
  SUPPORTED_STAMP_ICON_SET,
  TOWN_MAP,
  isValidSlug,
  isWithinSarawakBounds,
} from "@/lib/constants/sarawak";

export interface HealthIssue {
  id: string;
  severity: "error" | "warning";
  entityType: "place" | "stamp";
  entityId: string;
  entityName: string;
  code: string;
  message: string;
}

export async function GET(request: Request) {
  try {
    await verifyAdminRequest(request);
    const supabase = getSupabaseAdmin();

    const [placesRes, stampsRes] = await Promise.all([
      supabase.from("places").select("*"),
      supabase.from("stamps").select("*"),
    ]);

    if (placesRes.error) throw new Error(placesRes.error.message);
    if (stampsRes.error) throw new Error(stampsRes.error.message);

    const places = placesRes.data ?? [];
    const stamps = stampsRes.data ?? [];
    const placeMap = new Map(places.map((p) => [p.id as string, p]));
    const issues: HealthIssue[] = [];

    const push = (issue: Omit<HealthIssue, "id">) => {
      issues.push({
        id: `${issue.entityType}:${issue.entityId}:${issue.code}`,
        ...issue,
      });
    };

    for (const p of places) {
      if (!isValidSlug(p.id)) {
        push({
          severity: "warning",
          entityType: "place",
          entityId: p.id,
          entityName: p.name || p.id,
          code: "MALFORMED_ID",
          message: `Place ID "${p.id}" contains non-slug characters.`,
        });
      }
      if (!p.name?.trim() || !p.description?.trim()) {
        push({
          severity: "error",
          entityType: "place",
          entityId: p.id,
          entityName: p.name || p.id,
          code: "MISSING_REQUIRED_TEXT",
          message: "Missing required name or description.",
        });
      }
      if (!p.town_id || !ALL_KNOWN_TOWN_MAP.has(p.town_id)) {
        push({
          severity: "error",
          entityType: "place",
          entityId: p.id,
          entityName: p.name || p.id,
          code: "INVALID_TOWN",
          message: `Town ID "${p.town_id ?? ""}" is not a known Sarawak town.`,
        });
      } else if (!TOWN_MAP.has(p.town_id)) {
        push({
          severity: "warning",
          entityType: "place",
          entityId: p.id,
          entityName: p.name || p.id,
          code: "LEGACY_TOWN",
          message: `Town "${p.town_id}" is a park locality outside the fixed 22-town taxonomy.`,
        });
      }
      if (
        p.latitude === null ||
        p.longitude === null ||
        !isWithinSarawakBounds(Number(p.latitude), Number(p.longitude))
      ) {
        push({
          severity: "error",
          entityType: "place",
          entityId: p.id,
          entityName: p.name || p.id,
          code: "OUT_OF_SARAWAK_BOUNDS",
          message: `Coordinates (${p.latitude}, ${p.longitude}) are outside Sarawak bounds.`,
        });
      }
      if (!p.image_url?.trim() && !p.asset_path?.trim()) {
        push({
          severity: "warning",
          entityType: "place",
          entityId: p.id,
          entityName: p.name || p.id,
          code: "MISSING_IMAGE",
          message: "Place has no image_url or asset_path.",
        });
      }
      if (p.category === "events") {
        if (!p.event_start || !p.event_end) {
          push({
            severity: "error",
            entityType: "place",
            entityId: p.id,
            entityName: p.name || p.id,
            code: "EVENT_MISSING_DATES",
            message: "Event is missing event_start or event_end timestamp.",
          });
        } else if (new Date(p.event_end) < new Date(p.event_start)) {
          push({
            severity: "error",
            entityType: "place",
            entityId: p.id,
            entityName: p.name || p.id,
            code: "EVENT_INVALID_RANGE",
            message: "Event end timestamp is earlier than event start.",
          });
        }
      }
    }

    for (const s of stamps) {
      if (!isValidSlug(s.id)) {
        push({
          severity: "warning",
          entityType: "stamp",
          entityId: s.id,
          entityName: s.name || s.id,
          code: "MALFORMED_ID",
          message: `Badge ID "${s.id}" contains non-slug characters.`,
        });
      }
      if (!s.name?.trim() || !s.description?.trim() || !s.icon_name?.trim()) {
        push({
          severity: "error",
          entityType: "stamp",
          entityId: s.id,
          entityName: s.name || s.id,
          code: "MISSING_REQUIRED_FIELDS",
          message: "Badge is missing required name, description, or icon_name.",
        });
      }
      if (!s.icon_name?.trim() || !SUPPORTED_STAMP_ICON_SET.has(s.icon_name)) {
        push({
          severity: "warning",
          entityType: "stamp",
          entityId: s.id,
          entityName: s.name || s.id,
          code: "UNSUPPORTED_ICON",
          message: `icon_name "${s.icon_name}" is not supported by the mobile app (falls back to auto_awesome_outlined).`,
        });
      }
      if (!s.town_id || !ALL_KNOWN_TOWN_MAP.has(s.town_id)) {
        push({
          severity: "error",
          entityType: "stamp",
          entityId: s.id,
          entityName: s.name || s.id,
          code: "INVALID_TOWN",
          message: `Town ID "${s.town_id ?? ""}" is not in the 22 Sarawak towns taxonomy.`,
        });
      }
      if (s.method === "photo") {
        if (!s.place_id) {
          push({
            severity: "error",
            entityType: "stamp",
            entityId: s.id,
            entityName: s.name || s.id,
            code: "PHOTO_STAMP_NO_PLACE",
            message: "Photo stamp is missing a linked place_id.",
          });
        } else {
          const linked = placeMap.get(s.place_id);
          if (!linked) {
            push({
              severity: "error",
              entityType: "stamp",
              entityId: s.id,
              entityName: s.name || s.id,
              code: "PHOTO_STAMP_BROKEN_PLACE",
              message: `Linked place "${s.place_id}" does not exist.`,
            });
          } else if (linked.is_published === false) {
            push({
              severity: "warning",
              entityType: "stamp",
              entityId: s.id,
              entityName: s.name || s.id,
              code: "PHOTO_STAMP_UNPUBLISHED_PLACE",
              message: `Linked place "${linked.name}" (${s.place_id}) is currently unpublished.`,
            });
          }
        }
      }
    }

    return NextResponse.json({
      checkedAt: new Date().toISOString(),
      scannedPlaces: places.length,
      scannedStamps: stamps.length,
      errorCount: issues.filter((i) => i.severity === "error").length,
      warningCount: issues.filter((i) => i.severity === "warning").length,
      issues,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
