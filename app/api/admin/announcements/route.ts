import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyAdminRequest, handleApiError, logAdminAudit } from "@/lib/auth/server";
import { getFirebaseAdminAuth } from "@/lib/firebase/admin";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isSampleEmail } from "@/lib/utils";

const announcementSchema = z.object({
  title: z.string().min(1).max(120),
  body: z.string().min(1).max(500),
  audience: z.enum(["all_registered", "specific"]),
  targetIdentifiers: z.array(z.string()).optional(),
  preview: z.boolean().optional(),
});

async function resolveTargetUserIds(
  audience: "all_registered" | "specific",
  targetIdentifiers: string[] = []
) {
  const adminAuth = getFirebaseAdminAuth();
  const supabase = getSupabaseAdmin();

  const [fbList, dbUsersRes, fcmTokensRes] = await Promise.all([
    adminAuth.listUsers(1000),
    supabase.from("users").select("user_id, username, gmail, name, is_disabled"),
    supabase.from("user_fcm_tokens").select("user_id"),
  ]);

  const fbUsers = fbList.users;
  const fbUidSet = new Set(fbUsers.filter((u) => !u.disabled).map((u) => u.uid));
  const dbUsers = dbUsersRes.data ?? [];
  const fcmUserSet = new Set((fcmTokensRes.data ?? []).map((t) => t.user_id as string));

  let matchedIds: string[] = [];

  if (audience === "all_registered") {
    // Only registered Firebase Auth users who have a Supabase users row (FK) and are not sample accounts
    matchedIds = dbUsers
      .filter(
        (u) =>
          fbUidSet.has(u.user_id) &&
          !u.is_disabled &&
          !isSampleEmail(u.gmail)
      )
      .map((u) => u.user_id as string);
  } else {
    const needles = targetIdentifiers.map((s) => s.trim().toLowerCase()).filter(Boolean);
    const matched = new Set<string>();
    for (const u of dbUsers) {
      const uid = (u.user_id ?? "").toLowerCase();
      const username = (u.username ?? "").toLowerCase();
      const gmail = (u.gmail ?? "").toLowerCase();
      if (needles.some((n) => n === uid || n === username || n === gmail)) {
        matched.add(u.user_id);
      }
    }
    matchedIds = Array.from(matched);
  }

  const activeFcmRecipients = matchedIds.filter((uid) => fcmUserSet.has(uid)).length;
  return { matchedIds, activeFcmRecipients };
}

export async function GET(request: Request) {
  try {
    await verifyAdminRequest(request);
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("notifications")
      .select("id, user_id, actor_id, actor_name, title, body, target_id, is_read, created_at")
      .eq("type", "announcement")
      .order("created_at", { ascending: false })
      .limit(1000);

    if (error) throw new Error(error.message);

    const now = new Date();
    // Map announcement batch -> sending admin (from audit log)
    const { data: auditRows } = await supabase
      .from("admin_audit_logs")
      .select("target_id, admin_email, admin_uid")
      .eq("action_type", "announcement.send");
    const senderByBatch = new Map(
      (auditRows ?? []).map((a) => [a.target_id as string, (a.admin_email || a.admin_uid) as string])
    );
    void now;

    const batches = new Map<
      string,
      {
        batchId: string;
        title: string;
        body: string;
        senderName: string;
        senderUid: string | null;
        createdAt: string;
        recipientCount: number;
        readCount: number;
      }
    >();

    for (const row of data ?? []) {
      const key =
        row.target_id || `${row.title}::${String(row.created_at).slice(0, 16)}`;
      const existing = batches.get(key);
      if (existing) {
        existing.recipientCount += 1;
        if (row.is_read) existing.readCount += 1;
      } else {
        batches.set(key, {
          batchId: key,
          title: row.title,
          body: row.body,
          senderName: senderByBatch.get(row.target_id ?? "") ?? row.actor_name ?? "Admin",
          senderUid: row.actor_id,
          createdAt: row.created_at,
          recipientCount: 1,
          readCount: row.is_read ? 1 : 0,
        });
      }
    }

    return NextResponse.json({ history: Array.from(batches.values()) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await verifyAdminRequest(request);
    const body = await request.json();
    const parsed = announcementSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid announcement payload." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const { matchedIds, activeFcmRecipients } = await resolveTargetUserIds(
      d.audience,
      d.targetIdentifiers
    );

    if (d.preview) {
      return NextResponse.json({
        estimatedRecipients: matchedIds.length,
        activeFcmRecipients,
      });
    }

    if (matchedIds.length === 0) {
      return NextResponse.json(
        { error: "No matching registered users found for this target audience." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    // Ensure actor_id only references an existing public.users row (FK safety)
    const { data: actorDbRow } = await supabase
      .from("users")
      .select("user_id")
      .eq("user_id", actor.uid)
      .maybeSingle();

    const batchId = `announcement:${crypto.randomUUID()}`;
    const rows = matchedIds.map((uid) => ({
      user_id: uid,
      actor_id: null,
      actor_name: "Trippii",
      actor_avatar: "preset:hornbill",
      type: "announcement",
      title: d.title.trim(),
      body: d.body.trim(),
      target_id: batchId,
      is_read: false,
    }));

    // Insert in chunks of 100
    for (let i = 0; i < rows.length; i += 100) {
      const chunk = rows.slice(i, i + 100);
      const { error } = await supabase.from("notifications").insert(chunk);
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
    }

    await logAdminAudit({
      actor,
      actionType: "announcement.send",
      targetType: "announcement",
      targetId: batchId,
      metadata: {
        title: d.title.trim(),
        audience: d.audience,
        recipientCount: matchedIds.length,
        activeFcmRecipients,
      },
    });

    return NextResponse.json(
      {
        ok: true,
        batchId,
        recipientCount: matchedIds.length,
        activeFcmRecipients,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
