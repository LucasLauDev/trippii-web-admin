import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyAdminRequest, handleApiError, logAdminAudit } from "@/lib/auth/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { ALL_KNOWN_TOWN_MAP, TOWN_MAP, isValidSlug } from "@/lib/constants/sarawak";

const createStampSchema = z.object({
  id: z.string().min(2).max(120),
  name: z.string().min(1).max(200),
  town_id: z.string().min(1),
  icon_name: z.string().min(1).max(100),
  description: z.string().min(1).max(2000),
  method: z.enum(["arrival", "photo"]),
  place_id: z.string().nullable().optional(),
  place_name: z.string().nullable().optional(),
  image_url: z.string().url().nullable().or(z.literal("")).optional(),
  event_start: z.string().nullable().optional(),
  event_end: z.string().nullable().optional(),
  is_published: z.boolean().optional(),
});

export async function GET(request: Request) {
  try {
    await verifyAdminRequest(request);
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") ?? "").trim().toLowerCase();
    const townId = searchParams.get("town_id") ?? "all";
    const method = searchParams.get("method") ?? "all";
    const windowFilter = searchParams.get("window") ?? "all"; // all | upcoming | available | ended

    const supabase = getSupabaseAdmin();
    const [stampsRes, earnedRes] = await Promise.all([
      supabase.from("stamps").select("*").order("created_at", { ascending: false }),
      supabase.from("user_stamps").select("stamp_id, is_sample_photo, is_demo_arrival"),
    ]);

    if (stampsRes.error) throw new Error(stampsRes.error.message);

    const earnedMap = new Map<string, number>();
    const demoMap = new Map<string, number>();
    for (const row of earnedRes.data ?? []) {
      earnedMap.set(row.stamp_id, (earnedMap.get(row.stamp_id) ?? 0) + 1);
      if (row.is_sample_photo || row.is_demo_arrival) {
        demoMap.set(row.stamp_id, (demoMap.get(row.stamp_id) ?? 0) + 1);
      }
    }

    const now = new Date();
    const items = (stampsRes.data ?? [])
      .map((s) => {
        const start = s.event_start ? new Date(s.event_start) : null;
        const end = s.event_end ? new Date(s.event_end) : null;
        let windowStatus: "upcoming" | "available" | "ended" = "available";
        if (start && now < start) windowStatus = "upcoming";
        else if (end && now > end) windowStatus = "ended";
        return {
          ...s,
          earnedCount: earnedMap.get(s.id) ?? 0,
          demoCount: demoMap.get(s.id) ?? 0,
          windowStatus,
        };
      })
      .filter((s) => {
        if (townId !== "all" && s.town_id !== townId) return false;
        if (method !== "all" && s.method !== method) return false;
        if (windowFilter !== "all" && s.windowStatus !== windowFilter) return false;
        if (q) {
          const hay = `${s.id} ${s.name} ${s.town_id} ${s.place_name ?? ""} ${s.description}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    return NextResponse.json({ items, total: items.length });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await verifyAdminRequest(request);
    const body = await request.json();
    const parsed = createStampSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid badge payload." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (!isValidSlug(d.id)) {
      return NextResponse.json(
        { error: "Badge ID must be a lowercase slug (e.g., stamp-kuching-laksa)." },
        { status: 400 }
      );
    }
    if (!ALL_KNOWN_TOWN_MAP.has(d.town_id)) {
      return NextResponse.json({ error: `Invalid town_id '${d.town_id}'.` }, { status: 400 });
    }
    if (d.event_start && d.event_end && new Date(d.event_end) < new Date(d.event_start)) {
      return NextResponse.json(
        { error: "Event end must be on or after event start." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    let resolvedPlaceName = d.place_name || null;
    if (d.place_id) {
      const { data: place } = await supabase
        .from("places")
        .select("id, name")
        .eq("id", d.place_id)
        .maybeSingle();
      if (!place) {
        return NextResponse.json(
          { error: `Linked place '${d.place_id}' does not exist in public.places.` },
          { status: 400 }
        );
      }
      resolvedPlaceName = resolvedPlaceName || place.name;
    }

    const { data, error } = await supabase
      .from("stamps")
      .insert({
        id: d.id,
        name: d.name.trim(),
        town_id: d.town_id,
        icon_name: d.icon_name.trim(),
        description: d.description.trim(),
        method: d.method,
        place_id: d.place_id || null,
        place_name: resolvedPlaceName,
        image_url: d.image_url || null,
        event_start: d.event_start || null,
        event_end: d.event_end || null,
        is_published: d.is_published ?? true,
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await logAdminAudit({
      actor,
      actionType: "stamp.create",
      targetType: "stamp",
      targetId: d.id,
      metadata: { name: d.name, town_id: d.town_id, method: d.method },
    });

    return NextResponse.json({ item: data }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
