import { NextResponse } from "next/server";
import { verifyAdminRequest, handleApiError } from "@/lib/auth/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  try {
    await verifyAdminRequest(request);
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") ?? "").trim().toLowerCase();
    const status = searchParams.get("status") ?? "all"; // all | visible | hidden
    const hasMedia = searchParams.get("hasMedia") ?? "all";
    const hasItinerary = searchParams.get("hasItinerary") ?? "all";

    const supabase = getSupabaseAdmin();
    const [postsRes, likesRes, commentsRes] = await Promise.all([
      supabase
        .from("social_posts")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase.from("social_likes").select("post_id"),
      supabase
        .from("social_comments")
        .select("*")
        .order("created_at", { ascending: true }),
    ]);

    if (postsRes.error) throw new Error(postsRes.error.message);

    const likesMap = new Map<string, number>();
    for (const l of likesRes.data ?? []) {
      likesMap.set(l.post_id, (likesMap.get(l.post_id) ?? 0) + 1);
    }

    const commentsMap = new Map<string, typeof commentsRes.data>();
    for (const c of commentsRes.data ?? []) {
      const list = commentsMap.get(c.post_id) ?? [];
      list.push(c);
      commentsMap.set(c.post_id, list);
    }

    const items = (postsRes.data ?? [])
      .map((p) => ({
        ...p,
        likesCount: likesMap.get(p.id) ?? 0,
        comments: commentsMap.get(p.id) ?? [],
        commentsCount: (commentsMap.get(p.id) ?? []).length,
      }))
      .filter((p) => {
        if (status === "visible" && p.is_hidden) return false;
        if (status === "hidden" && !p.is_hidden) return false;
        if (hasMedia === "yes" && !p.photo_url) return false;
        if (hasMedia === "no" && p.photo_url) return false;
        if (hasItinerary === "yes" && !p.itinerary_id && !p.itinerary) return false;
        if (hasItinerary === "no" && (p.itinerary_id || p.itinerary)) return false;
        if (q) {
          const hay = `${p.id} ${p.author_name} ${p.author_id} ${p.caption} ${p.location}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    return NextResponse.json({ items, total: items.length });
  } catch (err) {
    return handleApiError(err);
  }
}
