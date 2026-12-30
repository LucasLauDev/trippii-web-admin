import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { DecodedIdToken } from "firebase-admin/auth";
import { getFirebaseAdminAuth } from "@/lib/firebase/admin";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const ADMIN_SESSION_COOKIE = "trippii_admin_session";
export const SESSION_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 5; // 5 days

export interface AdminActor {
  uid: string;
  email: string;
  name: string;
  picture?: string;
}

export class AdminAuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = "AdminAuthError";
    this.status = status;
  }
}

export function getAdminAllowlist(): Set<string> {
  const raw = process.env.ADMIN_ALLOWLIST_EMAILS ?? "";
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

export function isDecodedTokenAdmin(decoded: DecodedIdToken): boolean {
  if (decoded.admin === true || decoded.role === "admin") {
    return true;
  }
  const email = (decoded.email ?? "").toLowerCase();
  if (email && getAdminAllowlist().has(email)) {
    return true;
  }
  return false;
}

export async function verifyAdminRequest(request?: Request): Promise<AdminActor> {
  const adminAuth = getFirebaseAdminAuth();
  let decoded: DecodedIdToken | null = null;

  // 1. Check Authorization: Bearer <Firebase ID Token>
  const authHeader = request?.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const idToken = authHeader.slice(7).trim();
    if (idToken) {
      try {
        decoded = await adminAuth.verifyIdToken(idToken, true);
      } catch {
        throw new AdminAuthError("Invalid or expired Firebase ID token.", 401);
      }
    }
  }

  // 2. Fallback to HTTP-only session cookie
  if (!decoded) {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
    if (!sessionCookie) {
      throw new AdminAuthError("Authentication required.", 401);
    }
    try {
      decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
    } catch {
      throw new AdminAuthError("Session expired or revoked. Please sign in again.", 401);
    }
  }

  // 3. Verify admin role via Firebase custom claim or server allowlist
  if (!isDecodedTokenAdmin(decoded)) {
    throw new AdminAuthError("Access denied. This account does not have administrator privileges.", 403);
  }

  return {
    uid: decoded.uid,
    email: decoded.email ?? "",
    name: decoded.name ?? decoded.email ?? "Admin",
    picture: decoded.picture,
  };
}

export function handleApiError(err: unknown) {
  if (
    typeof err === "object" &&
    err !== null &&
    "digest" in err &&
    (err as { digest?: string }).digest === "NEXT_PRERENDER_INTERRUPTED"
  ) {
    throw err;
  }
  if (err instanceof AdminAuthError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  const message = err instanceof Error ? err.message : "Unexpected server error";
  console.error("[API Error]", err);
  return NextResponse.json({ error: message }, { status: 500 });
}

export async function logAdminAudit(params: {
  actor: AdminActor;
  actionType: string;
  targetType: string;
  targetId: string;
  reason?: string | null;
  metadata?: Record<string, unknown>;
}) {
  try {
    const supabase = getSupabaseAdmin();
    await supabase.from("admin_audit_logs").insert({
      admin_uid: params.actor.uid,
      admin_email: params.actor.email || null,
      action_type: params.actionType,
      target_type: params.targetType,
      target_id: params.targetId,
      reason: params.reason ?? null,
      metadata: params.metadata ?? {},
    });
  } catch (err) {
    console.error("[Audit Log Error]", err);
  }
}
