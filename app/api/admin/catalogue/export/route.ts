import { NextResponse } from "next/server";
import { verifyAdminRequest, handleApiError } from "@/lib/auth/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { toCsv } from "@/lib/utils";

export async function GET(request: Request) {
  try {
    await verifyAdminRequest(request);
    const { searchParams } = new URL(request.url);
    const target = searchParams.get("target") ?? "places"; // places | stamps | all
    const format = searchParams.get("format") ?? "json"; // json | csv

    const supabase = getSupabaseAdmin();
    const timestamp = new Date().toISOString().slice(0, 10);

    if (target === "all") {
      const [placesRes, stampsRes] = await Promise.all([
        supabase.from("places").select("*").eq("is_published", true).order("town_id"),
        supabase.from("stamps").select("*").eq("is_published", true).order("town_id"),
      ]);
      if (placesRes.error) throw new Error(placesRes.error.message);
      if (stampsRes.error) throw new Error(stampsRes.error.message);

      const payload = {
        exportedAt: new Date().toISOString(),
        places: placesRes.data ?? [],
        stamps: stampsRes.data ?? [],
      };
      return new NextResponse(JSON.stringify(payload, null, 2), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="trippii-catalogue-${timestamp}.json"`,
        },
      });
    }

    const table = target === "stamps" ? "stamps" : "places";
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .eq("is_published", true)
      .order("town_id");

    if (error) throw new Error(error.message);
    const rows = (data ?? []) as Record<string, unknown>[];

    if (format === "csv") {
      const csv = toCsv(rows);
      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="trippii-${table}-${timestamp}.csv"`,
        },
      });
    }

    return new NextResponse(JSON.stringify(rows, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="trippii-${table}-${timestamp}.json"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
