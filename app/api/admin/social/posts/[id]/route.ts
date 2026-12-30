import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyAdminRequest, handleApiError, logAdminAudit } from "@/lib/auth/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { deleteFromAppwriteByUrl } from "@/lib/appwrite/storage";

const patchPostSchema = z.object({
  is_hidden: z.boolean(),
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
    const parsed = patchPostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("social_posts")
      .update({
        is_hidden: parsed.data.is_hidden,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("id, is_hidden")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await logAdminAudit({
      actor,
      actionType: parsed.data.is_hidden ? "social_post.hide" : "social_post.restore",
      targetType: "social_post",
      targetId: id,
      reason: parsed.data.reason,
    });

    return NextResponse.json({ item: data });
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
      .from("social_posts")
      .select("id, author_id, photo_url")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }

    // Cascade delete dependent records cleanly before deleting post
    await Promise.all([
      supabase.from("social_comments").delete().eq("post_id", id),
      supabase.from("social_likes").delete().eq("post_id", id),
      supabase.from("social_bookmarks").delete().eq("post_id", id),
    ]);

    const { error } = await supabase.from("social_posts").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    // Skip shared seeded sample assets (Appwrite ids prefixed sample_)
    if (existing.photo_url && !/\/files\/sample_/.test(existing.photo_url)) {
      await deleteFromAppwriteByUrl(existing.photo_url).catch(() => false);
    }

    await logAdminAudit({
      actor,
      actionType: "social_post.delete",
      targetType: "social_post",
      targetId: id,
      metadata: { author_id: existing.author_id },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
