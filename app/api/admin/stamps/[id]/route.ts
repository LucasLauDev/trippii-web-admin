import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyAdminRequest, handleApiError, logAdminAudit } from "@/lib/auth/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { deleteFromAppwriteByUrl } from "@/lib/appwrite/storage";
import { ALL_KNOWN_TOWN_MAP } from "@/lib/constants/sarawak";

const updateStampSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1).max(200).optional(),
  town_id: z.string().min(1).optional(),
  icon_name: z.string().min(1).max(100).optional(),
  description: z.string().min(1).max(2000).optional(),
  method: z.enum(["arrival", "photo"]).optional(),
  place_id: z.string().nullable().optional(),
  place_name: z.string().nullable().optional(),
  image_url: z.string().url().nullable().or(z.literal("")).optional(),
  event_start: z.string().nullable().optional(),
  event_end: z.string().nullable().optional(),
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
    const parsed = updateStampSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid badge update." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: existing } = await supabase
      .from("stamps")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: "Badge not found." }, { status: 404 });
    }

    const d = parsed.data;
    if (d.id && d.id !== existing.id) {
      return NextResponse.json(
        { error: "Badge ID is immutable once created/published." },
        { status: 400 }
      );
    }
    if (d.town_id && !ALL_KNOWN_TOWN_MAP.has(d.town_id)) {
      return NextResponse.json({ error: `Invalid town_id '${d.town_id}'.` }, { status: 400 });
    }

    const nextStart = d.event_start !== undefined ? d.event_start : existing.event_start;
    const nextEnd = d.event_end !== undefined ? d.event_end : existing.event_end;
    if (nextStart && nextEnd && new Date(nextEnd) < new Date(nextStart)) {
      return NextResponse.json(
        { error: "Event end must be on or after event start." },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = {};
    if (d.place_id !== undefined) {
      if (d.place_id) {
        const { data: place } = await supabase
          .from("places")
          .select("id, name")
          .eq("id", d.place_id)
          .maybeSingle();
        if (!place) {
          return NextResponse.json(
            { error: `Linked place '${d.place_id}' does not exist.` },
            { status: 400 }
          );
        }
        updates.place_id = place.id;
        updates.place_name = d.place_name || place.name;
      } else {
        updates.place_id = null;
        updates.place_name = null;
      }
    } else if (d.place_name !== undefined) {
      updates.place_name = d.place_name || null;
    }

    const fields = [
      "name",
      "town_id",
      "icon_name",
      "description",
      "method",
      "event_start",
      "event_end",
      "is_published",
    ] as const;
    for (const f of fields) {
      if (d[f] !== undefined) updates[f] = d[f];
    }
    if (d.image_url !== undefined) updates.image_url = d.image_url || null;

    const { data: updated, error } = await supabase
      .from("stamps")
      .update(updates)
      .eq("id", id)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    if (
      d.image_url !== undefined &&
      existing.image_url &&
      existing.image_url !== (d.image_url || null)
    ) {
      await deleteFromAppwriteByUrl(existing.image_url).catch(() => false);
    }

    await logAdminAudit({
      actor,
      actionType:
        d.is_published !== undefined && d.is_published !== existing.is_published
          ? d.is_published
            ? "stamp.publish"
            : "stamp.archive"
          : "stamp.update",
      targetType: "stamp",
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
      .from("stamps")
      .select("id, name, image_url")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: "Badge not found." }, { status: 404 });
    }

    const { count: earnedCount } = await supabase
      .from("user_stamps")
      .select("id", { count: "exact", head: true })
      .eq("stamp_id", id);

    if ((earnedCount ?? 0) > 0) {
      return NextResponse.json(
        {
          error: `Cannot hard-delete "${existing.name}" because ${earnedCount} traveller(s) have already earned it. Archive (unpublish) it instead.`,
        },
        { status: 409 }
      );
    }

    const { error } = await supabase.from("stamps").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    if (existing.image_url) {
      await deleteFromAppwriteByUrl(existing.image_url).catch(() => false);
    }

    await logAdminAudit({
      actor,
      actionType: "stamp.delete",
      targetType: "stamp",
      targetId: id,
      metadata: { name: existing.name },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
