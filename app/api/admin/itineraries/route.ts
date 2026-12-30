import { NextResponse } from "next/server";
import { verifyAdminRequest, handleApiError } from "@/lib/auth/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  try {
    await verifyAdminRequest(request);
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") ?? "").trim().toLowerCase();
    const townId = searchParams.get("town_id") ?? "all";
    const minDays = Number(searchParams.get("minDays") ?? 0);
    const maxDays = Number(searchParams.get("maxDays") ?? 365);

    const supabase = getSupabaseAdmin();
    const [itinerariesRes, usersRes, linkedPostsRes, placesRes] = await Promise.all([
      supabase
        .from("itineraries")
        .select("*")
        .eq("is_public", true)
        .order("updated_at", { ascending: false }),
      supabase.from("users").select("user_id, name, username, gmail, avatar_url"),
      supabase
        .from("social_posts")
        .select("id, itinerary_id, author_name, caption, is_hidden, created_at")
        .not("itinerary_id", "is", null),
      supabase.from("places").select("id, name"),
    ]);
    const placeNames = new Map((placesRes.data ?? []).map((p) => [p.id as string, p.name as string]));

    if (itinerariesRes.error) throw new Error(itinerariesRes.error.message);

    const userMap = new Map(
      (usersRes.data ?? []).map((u) => [u.user_id as string, u])
    );

    const postsByItinerary = new Map<string, typeof linkedPostsRes.data>();
    for (const p of linkedPostsRes.data ?? []) {
      if (!p.itinerary_id) continue;
      const list = postsByItinerary.get(p.itinerary_id) ?? [];
      list.push(p);
      postsByItinerary.set(p.itinerary_id, list);
    }

    const items = (itinerariesRes.data ?? [])
      .map((it) => {
        const owner = userMap.get(it.owner_id);
        const collaborators = (it.collaborator_ids ?? []).map(
          (cid: string) => userMap.get(cid) ?? { user_id: cid, name: cid }
        );
        return {
          ...it,
          owner: owner ?? { user_id: it.owner_id, name: it.owner_id, username: null, gmail: "" },
          collaborators,
          linkedPosts: postsByItinerary.get(it.id) ?? [],
          resolvedStops: ((it.stops ?? []) as { id?: string; listingId: string; day: number | null; arrivalMinutes?: number; stayMinutes?: number; note?: string }[]).map((s) => ({
            ...s,
            placeName: placeNames.get(s.listingId) ?? null,
          })),
        };
      })
      .filter((it) => {
        if (townId !== "all" && !(it.destination_ids ?? []).includes(townId)) return false;
        if (it.days < minDays || it.days > maxDays) return false;
        if (q) {
          const hay = `${it.id} ${it.name} ${it.owner?.name ?? ""} ${it.owner?.username ?? ""} ${(it.destination_ids ?? []).join(" ")}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    return NextResponse.json({ items, total: items.length });
  } catch (err) {
    return handleApiError(err);
  }
}
