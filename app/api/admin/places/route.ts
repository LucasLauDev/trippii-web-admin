import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyAdminRequest, handleApiError, logAdminAudit } from "@/lib/auth/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { TOWN_MAP, isValidSlug, isWithinSarawakBounds } from "@/lib/constants/sarawak";

const createPlaceSchema = z.object({
  id: z.string().min(2).max(120),
  name: z.string().min(1).max(200),
  label: z.string().max(200).nullable().optional(),
  place_kind: z.enum(["listing", "city_landmark", "regional_landmark"]),
  landmark_kind: z.string().max(100).nullable().optional(),
  category: z.enum(["nature", "food", "coast", "stays", "culture", "events"]),
  type_label: z.string().max(100).nullable().optional(),
  town_id: z.string().min(1),
  locality: z.string().max(150).nullable().optional(),
  location: z.string().min(1).max(300),
  latitude: z.number(),
  longitude: z.number(),
  description: z.string().min(1).max(5000),
  image_url: z.string().url().nullable().or(z.literal("")).optional(),
  opening_hours: z.string().max(300).optional(),
  access_info: z.string().max(500).nullable().optional(),
  event_start: z.string().nullable().optional(),
  event_end: z.string().nullable().optional(),
  google_maps_cid: z.string().max(120).nullable().optional(),
  rating: z.number().min(0).max(5).nullable().optional(),
  review_count: z.number().int().min(0).nullable().optional(),
  source_url: z.string().url().nullable().or(z.literal("")).optional(),
  is_discover_featured: z.boolean().optional(),
  is_published: z.boolean().optional(),
});

export async function GET(request: Request) {
  try {
    await verifyAdminRequest(request);
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") ?? "").trim().toLowerCase();
    const placeKind = searchParams.get("place_kind") ?? "all";
    const category = searchParams.get("category") ?? "all";
    const townId = searchParams.get("town_id") ?? "all";
    const divisionId = searchParams.get("division_id") ?? "all";
    const publishStatus = searchParams.get("publish_status") ?? "all";
    const featured = searchParams.get("featured") ?? "all";

    const supabase = getSupabaseAdmin();
    let query = supabase
      .from("places")
      .select("*")
      .order("updated_at", { ascending: false });

    if (placeKind !== "all") query = query.eq("place_kind", placeKind);
    if (category !== "all") query = query.eq("category", category);
    if (townId !== "all") query = query.eq("town_id", townId);
    if (divisionId !== "all") query = query.eq("division_id", divisionId);
    if (publishStatus === "published") query = query.eq("is_published", true);
    if (publishStatus === "unpublished") query = query.eq("is_published", false);
    if (featured === "featured") query = query.eq("is_discover_featured", true);
    if (featured === "standard") query = query.eq("is_discover_featured", false);

    const { data, error } = await query;
    if (error) throw new Error(error.message);

    const filtered = (data ?? []).filter((p) => {
      if (!q) return true;
      const hay = `${p.id} ${p.name} ${p.location} ${p.town_id} ${p.category} ${p.locality ?? ""}`.toLowerCase();
      return hay.includes(q);
    });

    return NextResponse.json({ items: filtered, total: filtered.length });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await verifyAdminRequest(request);
    const body = await request.json();
    const parsed = createPlaceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid place payload." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (!isValidSlug(d.id)) {
      return NextResponse.json(
        { error: "ID must be a lowercase slug (e.g., kuching-waterfront)." },
        { status: 400 }
      );
    }

    const town = TOWN_MAP.get(d.town_id);
    if (!town) {
      return NextResponse.json(
        { error: `Invalid town_id '${d.town_id}'. Must be one of the 22 Sarawak towns.` },
        { status: 400 }
      );
    }

    if (!isWithinSarawakBounds(d.latitude, d.longitude)) {
      return NextResponse.json(
        {
          error:
            "Coordinates are outside valid Sarawak geographic bounds (Lat 0.6–5.2, Lng 109.4–115.8).",
        },
        { status: 400 }
      );
    }

    if (d.event_start && d.event_end) {
      if (new Date(d.event_end).getTime() < new Date(d.event_start).getTime()) {
        return NextResponse.json(
          { error: "Event end time must be on or after event start time." },
          { status: 400 }
        );
      }
    }

    const supabase = getSupabaseAdmin();
    const nowIso = new Date().toISOString();
    const { data, error } = await supabase
      .from("places")
      .insert({
        id: d.id,
        name: d.name.trim(),
        label: d.label || null,
        place_kind: d.place_kind,
        landmark_kind: d.landmark_kind || null,
        category: d.category,
        type_label: d.type_label || null,
        town_id: town.id,
        division_id: town.divisionId,
        locality: d.locality || null,
        location: d.location.trim(),
        latitude: d.latitude,
        longitude: d.longitude,
        description: d.description.trim(),
        image_url: d.image_url || null,
        opening_hours: d.opening_hours || "Open daily · Check locally before visiting",
        access_info: d.access_info || null,
        event_start: d.event_start || null,
        event_end: d.event_end || null,
        google_maps_cid: d.google_maps_cid || null,
        rating: d.rating ?? null,
        review_count: d.review_count ?? null,
        source_url: d.source_url || null,
        is_discover_featured: d.is_discover_featured ?? false,
        is_published: d.is_published ?? true,
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await logAdminAudit({
      actor,
      actionType: d.category === "events" ? "event.create" : "place.create",
      targetType: "place",
      targetId: d.id,
      metadata: { name: d.name, town_id: town.id, is_published: d.is_published ?? true },
    });

    return NextResponse.json({ item: data }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
