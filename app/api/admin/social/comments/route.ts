import { NextResponse } from "next/server";
import { verifyAdminRequest, handleApiError } from "@/lib/auth/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  try {
    await verifyAdminRequest(request);
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") ?? "").trim().toLowerCase();
    const status = searchParams.get("status") ?? "all";

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("social_comments")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw new Error(error.message);

    const items = (data ?? []).filter((c) => {
      if (status === "visible" && c.is_hidden) return false;
      if (status === "hidden" && !c.is_hidden) return false;
      if (q) {
        const hay = `${c.id} ${c.post_id} ${c.author_name} ${c.body}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return NextResponse.json({ items, total: items.length });
  } catch (err) {
    return handleApiError(err);
  }
}
