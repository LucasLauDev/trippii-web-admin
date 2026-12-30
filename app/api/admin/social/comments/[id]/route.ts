import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyAdminRequest, handleApiError, logAdminAudit } from "@/lib/auth/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

const patchCommentSchema = z.object({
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
    const parsed = patchCommentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("social_comments")
      .update({ is_hidden: parsed.data.is_hidden })
      .eq("id", id)
      .select("id, is_hidden")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await logAdminAudit({
      actor,
      actionType: parsed.data.is_hidden ? "social_comment.hide" : "social_comment.restore",
      targetType: "social_comment",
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

    const { error } = await supabase.from("social_comments").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await logAdminAudit({
      actor,
      actionType: "social_comment.delete",
      targetType: "social_comment",
      targetId: id,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
