import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyAdminRequest, handleApiError, logAdminAudit } from "@/lib/auth/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { deleteFromAppwriteByUrl } from "@/lib/appwrite/storage";

const takedownSchema = z.object({
  action: z.literal("takedown"),
  linkedPostsAction: z.enum(["keep", "unlink", "hide"]).default("keep"),
  reason: z.string().max(300).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await verifyAdminRequest(request);
    const { id } = await context.params;
    const body = await request.json();
    const parsed = takedownSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from("itineraries")
      .update({ is_public: false, updated_at: new Date().toISOString() })
      .eq("id", id);

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    if (parsed.data.linkedPostsAction === "unlink") {
      const now = new Date().toISOString();
      // Satisfy social_posts_check: caption non-empty OR photo_url OR itinerary
      const { data: linked } = await supabase
        .from("social_posts")
        .select("id, caption, photo_url")
        .eq("itinerary_id", id);
      for (const p of linked ?? []) {
        const needsCaption = !(p.caption ?? "").trim() && !p.photo_url;
        await supabase
          .from("social_posts")
          .update({
            itinerary_id: null,
            itinerary: null,
            updated_at: now,
            ...(needsCaption ? { caption: "Shared a trip" } : {}),
          })
          .eq("id", p.id);
      }
    } else if (parsed.data.linkedPostsAction === "hide") {
      await supabase
        .from("social_posts")
        .update({ is_hidden: true, updated_at: new Date().toISOString() })
        .eq("itinerary_id", id);
    }

    await logAdminAudit({
      actor,
      actionType: "itinerary.takedown",
      targetType: "itinerary",
      targetId: id,
      reason: parsed.data.reason,
      metadata: { linkedPostsAction: parsed.data.linkedPostsAction },
    });

    return NextResponse.json({ ok: true });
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

    // Unlink referencing posts first (FK + social_posts check constraint safe)
    const { data: linked } = await supabase
      .from("social_posts")
      .select("id, caption, photo_url")
      .eq("itinerary_id", id);
    for (const p of linked ?? []) {
      const needsCaption = !(p.caption ?? "").trim() && !p.photo_url;
      await supabase
        .from("social_posts")
        .update({
          itinerary_id: null,
          itinerary: null,
          ...(needsCaption ? { caption: "Shared a trip" } : {}),
        })
        .eq("id", p.id);
    }

    const { data: itin } = await supabase
      .from("itineraries")
      .select("cover_image_url")
      .eq("id", id)
      .maybeSingle();

    const { error } = await supabase.from("itineraries").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    if (itin?.cover_image_url) {
      await deleteFromAppwriteByUrl(itin.cover_image_url).catch(() => false);
    }

    await logAdminAudit({
      actor,
      actionType: "itinerary.delete",
      targetType: "itinerary",
      targetId: id,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
