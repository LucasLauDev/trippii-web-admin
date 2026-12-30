import { NextResponse } from "next/server";
import { verifyAdminRequest, handleApiError } from "@/lib/auth/server";
import { getFirebaseAdminAuth } from "@/lib/firebase/admin";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isSampleEmail } from "@/lib/utils";

export interface MergedUserRow {
  uid: string;
  email: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
  bio: string;
  providers: string[];
  disabled: boolean;
  isAdmin: boolean;
  accountType: "registered" | "sample";
  hasFirebaseAuth: boolean;
  hasSupabaseProfile: boolean;
  lastSignInTime: string | null;
  createdAt: string | null;
}

export async function GET(request: Request) {
  try {
    await verifyAdminRequest(request);
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") ?? "").trim().toLowerCase();
    const status = searchParams.get("status") ?? "all"; // all | active | disabled
    const role = searchParams.get("role") ?? "all"; // all | admin | user
    const accountType = searchParams.get("accountType") ?? "all"; // all | registered | sample
    const page = Math.max(1, Number(searchParams.get("page") ?? 1));
    const pageSize = Math.min(100, Math.max(5, Number(searchParams.get("pageSize") ?? 20)));

    const adminAuth = getFirebaseAdminAuth();
    const supabase = getSupabaseAdmin();

    const [fbList, dbUsersRes] = await Promise.all([
      adminAuth.listUsers(1000),
      supabase
        .from("users")
        .select("user_id, username, gmail, name, avatar_url, bio, role, is_disabled, created_at"),
    ]);

    if (dbUsersRes.error) {
      throw new Error(`Supabase users query failed: ${dbUsersRes.error.message}`);
    }

    const dbMap = new Map(
      (dbUsersRes.data ?? []).map((u) => [u.user_id as string, u])
    );
    const merged: MergedUserRow[] = [];
    const seen = new Set<string>();

    for (const fb of fbList.users) {
      seen.add(fb.uid);
      const db = dbMap.get(fb.uid);
      const email = fb.email ?? db?.gmail ?? "";
      const providers = fb.providerData.map((p) => p.providerId);
      const isAdmin =
        fb.customClaims?.admin === true ||
        fb.customClaims?.role === "admin" ||
        db?.role === "admin";
      const isSample = isSampleEmail(email);

      merged.push({
        uid: fb.uid,
        email,
        name: db?.name || fb.displayName || "Traveller",
        username: db?.username ?? null,
        avatarUrl: db?.avatar_url ?? fb.photoURL ?? null,
        bio: db?.bio ?? "",
        providers,
        disabled: fb.disabled || Boolean(db?.is_disabled),
        isAdmin,
        accountType: isSample ? "sample" : "registered",
        hasFirebaseAuth: true,
        hasSupabaseProfile: Boolean(db),
        lastSignInTime: fb.metadata.lastSignInTime ?? null,
        createdAt: db?.created_at ?? fb.metadata.creationTime ?? null,
      });
    }

    // Add DB-only profiles (e.g., sample @sample.trippii.invalid profiles with no Firebase Auth record)
    for (const db of dbUsersRes.data ?? []) {
      if (seen.has(db.user_id)) continue;
      const email = db.gmail ?? "";
      merged.push({
        uid: db.user_id,
        email,
        name: db.name || "Traveller",
        username: db.username ?? null,
        avatarUrl: db.avatar_url ?? null,
        bio: db.bio ?? "",
        providers: [],
        disabled: Boolean(db.is_disabled),
        isAdmin: db.role === "admin",
        accountType: "sample",
        hasFirebaseAuth: false,
        hasSupabaseProfile: true,
        lastSignInTime: null,
        createdAt: db.created_at ?? null,
      });
    }

    // Sort: registered first, then newest createdAt
    merged.sort((a, b) => {
      if (a.accountType !== b.accountType) {
        return a.accountType === "registered" ? -1 : 1;
      }
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tb - ta;
    });

    // Apply filters
    const filtered = merged.filter((u) => {
      if (status === "active" && u.disabled) return false;
      if (status === "disabled" && !u.disabled) return false;
      if (role === "admin" && !u.isAdmin) return false;
      if (role === "user" && u.isAdmin) return false;
      if (accountType !== "all" && u.accountType !== accountType) return false;
      if (q) {
        const hay = `${u.uid} ${u.email} ${u.name} ${u.username ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const total = filtered.length;
    const start = (page - 1) * pageSize;
    const items = filtered.slice(start, start + pageSize);

    return NextResponse.json({
      items,
      total,
      page,
      pageSize,
      summary: {
        totalAll: merged.length,
        registered: merged.filter((u) => u.accountType === "registered").length,
        sample: merged.filter((u) => u.accountType === "sample").length,
        admins: merged.filter((u) => u.isAdmin).length,
        disabled: merged.filter((u) => u.disabled).length,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
