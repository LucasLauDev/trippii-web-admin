import { NextResponse } from "next/server";
import { verifyAdminRequest, handleApiError } from "@/lib/auth/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { SARAWAK_DIVISIONS, SARAWAK_TOWNS } from "@/lib/constants/sarawak";

export async function GET(request: Request) {
  try {
    await verifyAdminRequest(request);
    const supabase = getSupabaseAdmin();

    const [placesRes, stampsRes] = await Promise.all([
      supabase.from("places").select("id, town_id, category, is_published"),
      supabase.from("stamps").select("id, town_id, is_published"),
    ]);

    if (placesRes.error) throw new Error(placesRes.error.message);
    if (stampsRes.error) throw new Error(stampsRes.error.message);

    const places = placesRes.data ?? [];
    const stamps = stampsRes.data ?? [];

    const townStats = SARAWAK_TOWNS.map((town) => {
      const townPlaces = places.filter((p) => p.town_id === town.id);
      const townEvents = townPlaces.filter((p) => p.category === "events");
      const townStamps = stamps.filter((s) => s.town_id === town.id);
      return {
        ...town,
        placesCount: townPlaces.length,
        publishedPlacesCount: townPlaces.filter((p) => p.is_published !== false).length,
        eventsCount: townEvents.length,
        stampsCount: townStamps.length,
      };
    });

    const divisions = SARAWAK_DIVISIONS.map((div) => {
      const towns = townStats.filter((t) => t.divisionId === div.id);
      return {
        ...div,
        towns,
        totalPlaces: towns.reduce((acc, t) => acc + t.placesCount, 0),
        totalEvents: towns.reduce((acc, t) => acc + t.eventsCount, 0),
        totalStamps: towns.reduce((acc, t) => acc + t.stampsCount, 0),
      };
    });

    return NextResponse.json({
      divisions,
      townCount: SARAWAK_TOWNS.length,
      divisionCount: SARAWAK_DIVISIONS.length,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
