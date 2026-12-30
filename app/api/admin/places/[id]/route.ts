import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyAdminRequest, handleApiError, logAdminAudit } from "@/lib/auth/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { deleteFromAppwriteByUrl } from "@/lib/appwrite/storage";
import { ALL_KNOWN_TOWN_MAP, TOWN_MAP, isWithinSarawakBounds } from "@/lib/constants/sarawak";

const updatePlaceSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1).max(200).optional(),
  label: z.string().max(200).nullable().optional(),
  place_kind: z.enum(["listing", "city_landmark", "regional_landmark"]).optional(),
  landmark_kind: z.string().max(100).nullable().optional(),
  category: z.enum(["nature", "food", "coast", "stays", "culture", "events"]).optional(),
  type_label: z.string().max(100).nullable().optional(),
  town_id: z.string().min(1).optional(),
  locality: z.string().max(150).nullable().optional(),
  location: z.string().min(1).max(300).optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  description: z.string().min(1).max(5000).optional(),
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

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await verifyAdminRequest(request);
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updatePlaceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid update payload." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: existing, error: fetchErr } = await supabase
      .from("places")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr) throw new Error(fetchErr.message);
    if (!existing) {
      return NextResponse.json({ error: "Place not found." }, { status: 404 });
    }

    const d = parsed.data;
    if (d.id && d.id !== existing.id) {
      return NextResponse.json(
        { error: "Place ID is immutable once created/published and cannot be changed." },
        { status: 400 }
      );
    }

    const nextLat = d.latitude ?? existing.latitude;
    const nextLng = d.longitude ?? existing.longitude;
    if (!isWithinSarawakBounds(nextLat, nextLng)) {
      return NextResponse.json(
        {
          error:
            "Coordinates are outside valid Sarawak geographic bounds (Lat 0.6–5.2, Lng 109.4–115.8).",
        },
        { status: 400 }
      );
    }

    const nextStart = d.event_start !== undefined ? d.event_start : existing.event_start;
    const nextEnd = d.event_end !== undefined ? d.event_end : existing.event_end;
    if (nextStart && nextEnd && new Date(nextEnd).getTime() < new Date(nextStart).getTime()) {
      return NextResponse.json(
        { error: "Event end time must be on or after event start time." },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (d.town_id !== undefined) {
      // New towns must come from the 22 Sarawak towns; unchanged legacy park localities are tolerated
      const town =
        d.town_id === existing.town_id ? ALL_KNOWN_TOWN_MAP.get(d.town_id) : TOWN_MAP.get(d.town_id);
      if (!town) {
        return NextResponse.json(
          { error: `Invalid town_id '${d.town_id}'. Must be one of the 22 Sarawak towns.` },
          { status: 400 }
        );
      }
      updates.town_id = town.id;
      updates.division_id = town.divisionId;
    }

    const copyFields = [
      "name",
      "label",
      "place_kind",
      "landmark_kind",
      "category",
      "type_label",
      "locality",
      "location",
      "latitude",
      "longitude",
      "description",
      "opening_hours",
      "access_info",
      "event_start",
      "event_end",
      "google_maps_cid",
      "rating",
      "review_count",
      "is_discover_featured",
      "is_published",
    ] as const;

    for (const key of copyFields) {
      if (d[key] !== undefined) updates[key] = d[key];
    }
    if (d.image_url !== undefined) updates.image_url = d.image_url || null;
    if (d.source_url !== undefined) updates.source_url = d.source_url || null;

    const { data: updated, error: updErr } = await supabase
      .from("places")
      .update(updates)
      .eq("id", id)
      .select("*")
      .single();

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 400 });
    }

    // Clean up replaced Appwrite image if changed
    if (
      d.image_url !== undefined &&
      existing.image_url &&
      existing.image_url !== (d.image_url || null)
    ) {
      await deleteFromAppwriteByUrl(existing.image_url).catch(() => false);
    }

    const actionType =
      d.is_published !== undefined && d.is_published !== existing.is_published
        ? d.is_published
          ? "place.publish"
          : "place.unpublish"
        : "place.update";

    await logAdminAudit({
      actor,
      actionType,
      targetType: "place",
      targetId: id,
      metadata: { name: updated.name, is_published: updated.is_published },
    });

    return NextResponse.json({ item: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await verifyAdminRequest(request);
    const { id } = await context.params;
    const supabase = getSupabaseAdmin();

    const { data: existing } = await supabase
      .from("places")
      .select("id, name, image_url")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: "Place not found." }, { status: 404 });
    }

    // Check references in stamps.place_id, users.saved_place_ids, and itineraries.stops
    const [stampsRef, usersRef, itinerariesRes] = await Promise.all([
      supabase.from("stamps").select("id", { count: "exact", head: true }).eq("place_id", id),
      supabase
        .from("users")
        .select("user_id", { count: "exact", head: true })
        .contains("saved_place_ids", [id]),
      supabase.from("itineraries").select("id, stops"),
    ]);

    const itineraryRefCount = (itinerariesRes.data ?? []).filter((it) => {
      const text = JSON.stringify(it.stops ?? []);
      return text.includes(`"${id}"`);
    }).length;

    const refs: string[] = [];
    if ((stampsRef.count ?? 0) > 0) refs.push(`${stampsRef.count} passport badge(s)`);
    if ((usersRef.count ?? 0) > 0) refs.push(`${usersRef.count} user saved list(s)`);
    if (itineraryRefCount > 0) refs.push(`${itineraryRefCount} itinerary stop(s)`);

    if (refs.length > 0) {
      return NextResponse.json(
        {
          error: `Cannot hard-delete "${existing.name}" because it is referenced by ${refs.join(", ")}. Unpublish it instead to preserve mobile references.`,
        },
        { status: 409 }
      );
    }

    const { error: delErr } = await supabase.from("places").delete().eq("id", id);
    if (delErr) {
      return NextResponse.json({ error: delErr.message }, { status: 400 });
    }

    if (existing.image_url) {
      await deleteFromAppwriteByUrl(existing.image_url).catch(() => false);
    }

    await logAdminAudit({
      actor,
      actionType: "place.delete",
      targetType: "place",
      targetId: id,
      metadata: { name: existing.name },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
