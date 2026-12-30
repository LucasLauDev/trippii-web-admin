import { NextResponse } from "next/server";
import { verifyAdminRequest, handleApiError } from "@/lib/auth/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  try {
    await verifyAdminRequest(request);
    const { searchParams } = new URL(request.url);
    const admin = (searchParams.get("admin") ?? "").trim().toLowerCase();
    const actionType = searchParams.get("action_type") ?? "all";
    const from = searchParams.get("from");
    const to = searchParams.get("to");

    const supabase = getSupabaseAdmin();
    let query = supabase
      .from("admin_audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);

    if (actionType !== "all") query = query.eq("action_type", actionType);
    if (from) query = query.gte("created_at", new Date(from).toISOString());
    if (to) {
      const end = new Date(to);
      end.setHours(23, 59, 59, 999);
      query = query.lte("created_at", end.toISOString());
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);

    const items = (data ?? []).filter((row) => {
      if (!admin) return true;
      const hay = `${row.admin_uid} ${row.admin_email ?? ""}`.toLowerCase();
      return hay.includes(admin);
    });

    return NextResponse.json({ items, total: items.length });
  } catch (err) {
    return handleApiError(err);
  }
}
