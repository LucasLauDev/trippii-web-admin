import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyAdminRequest, handleApiError, logAdminAudit } from "@/lib/auth/server";
import { getFirebaseAdminAuth } from "@/lib/firebase/admin";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isSampleEmail } from "@/lib/utils";
import { deleteFromAppwriteByUrl } from "@/lib/appwrite/storage";

const patchUserSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("toggle_disable"),
    disabled: z.boolean(),
    reason: z.string().max(300).optional(),
  }),
  z.object({
    action: z.literal("set_admin"),
    isAdmin: z.boolean(),
    reason: z.string().max(300).optional(),
  }),
  z.object({
    action: z.literal("password_reset"),
  }),
  z.object({
    action: z.literal("set_password"),
    newPassword: z.string().min(6).max(128),
    reason: z.string().max(300).optional(),
  }),
  z.object({
    action: z.literal("moderate_profile"),
    name: z.string().min(1).max(100),
    username: z
      .string()
      .regex(/^[A-Za-z0-9_.-]{3,32}$/, "Username must be 3-32 chars (letters, digits, _, ., -)")
      .nullable()
      .optional(),
    bio: z.string().max(300).optional(),
    avatar_url: z
      .string()
      .refine((v) => v === "" || /^preset:(hornbill|bear|cat|bird)$/.test(v) || /^https?:\/\//i.test(v), {
        message: "Avatar must be a preset:<hornbill|bear|cat|bird> token or an HTTP(S) URL.",
      })
      .nullable()
      .optional(),
    reason: z.string().max(300).optional(),
  }),
]);

export async function GET(
  request: Request,
  context: { params: Promise<{ uid: string }> }
) {
  try {
    await verifyAdminRequest(request);
    const { uid } = await context.params;
    const adminAuth = getFirebaseAdminAuth();
    const supabase = getSupabaseAdmin();

    const [fbUser, dbUserRes, itinerariesRes, postsRes, commentsRes, stampsRes, tokensRes] =
      await Promise.all([
        adminAuth.getUser(uid).catch(() => null),
        supabase.from("users").select("*").eq("user_id", uid).maybeSingle(),
        supabase
          .from("itineraries")
          .select("id", { count: "exact", head: true })
          .eq("owner_id", uid),
        supabase
          .from("social_posts")
          .select("id", { count: "exact", head: true })
          .eq("author_id", uid),
        supabase
          .from("social_comments")
          .select("id", { count: "exact", head: true })
          .eq("author_id", uid),
        supabase
          .from("user_stamps")
          .select("id", { count: "exact", head: true })
          .eq("user_id", uid),
        supabase
          .from("user_fcm_tokens")
          .select("token", { count: "exact", head: true })
          .eq("user_id", uid),
      ]);

    if (!fbUser && !dbUserRes.data) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const db = dbUserRes.data;
    const email = fbUser?.email ?? db?.gmail ?? "";
    const providers = fbUser ? fbUser.providerData.map((p) => p.providerId) : [];
    const hasPasswordProvider = providers.includes("password");

    return NextResponse.json({
      user: {
        uid,
        email,
        name: db?.name || fbUser?.displayName || "Traveller",
        username: db?.username ?? null,
        avatarUrl: db?.avatar_url ?? fbUser?.photoURL ?? null,
        bio: db?.bio ?? "",
        providers,
        hasPasswordProvider,
        disabled: Boolean(fbUser?.disabled || db?.is_disabled),
        isAdmin:
          fbUser?.customClaims?.admin === true ||
          fbUser?.customClaims?.role === "admin" ||
          db?.role === "admin",
        accountType: !fbUser || isSampleEmail(email) ? "sample" : "registered",
        hasFirebaseAuth: Boolean(fbUser),
        hasSupabaseProfile: Boolean(db),
        emailVerified: fbUser?.emailVerified ?? false,
        lastSignInTime: fbUser?.metadata.lastSignInTime ?? null,
        createdAt: db?.created_at ?? fbUser?.metadata.creationTime ?? null,
        counts: {
          savedPlaces: Array.isArray(db?.saved_place_ids) ? db.saved_place_ids.length : 0,
          itineraries: itinerariesRes.count ?? 0,
          posts: postsRes.count ?? 0,
          comments: commentsRes.count ?? 0,
          earnedStamps: stampsRes.count ?? 0,
          fcmTokens: tokensRes.count ?? 0,
        },
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ uid: string }> }
) {
  try {
    const actor = await verifyAdminRequest(request);
    const { uid } = await context.params;
    const body = await request.json();
    const parsed = patchUserSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request payload." },
        { status: 400 }
      );
    }

    const adminAuth = getFirebaseAdminAuth();
    const supabase = getSupabaseAdmin();
    const payload = parsed.data;

    if (payload.action === "toggle_disable") {
      if (uid === actor.uid && payload.disabled) {
        return NextResponse.json(
          { error: "You cannot disable your own active admin account." },
          { status: 400 }
        );
      }

      const fbUser = await adminAuth.getUser(uid).catch(() => null);
      if (fbUser) {
        await adminAuth.updateUser(uid, { disabled: payload.disabled });
        if (payload.disabled) {
          await adminAuth.revokeRefreshTokens(uid);
        }
      }

      await supabase
        .from("users")
        .update({ is_disabled: payload.disabled, updated_at: new Date().toISOString() })
        .eq("user_id", uid);

      await logAdminAudit({
        actor,
        actionType: payload.disabled ? "user.disable" : "user.enable",
        targetType: "user",
        targetId: uid,
        reason: payload.reason,
      });

      return NextResponse.json({ ok: true, disabled: payload.disabled });
    }

    if (payload.action === "set_admin") {
      const fbUser = await adminAuth.getUser(uid).catch(() => null);
      if (!fbUser) {
        return NextResponse.json(
          { error: "Only Firebase Auth registered accounts can hold admin privileges." },
          { status: 400 }
        );
      }

      // Safeguard: prevent currently signed-in admin from revoking their own access if last admin
      if (!payload.isAdmin && uid === actor.uid) {
        const allUsers = await adminAuth.listUsers(1000);
        const adminCount = allUsers.users.filter(
          (u) => u.customClaims?.admin === true || u.customClaims?.role === "admin"
        ).length;
        if (adminCount <= 1) {
          return NextResponse.json(
            {
              error:
                "Safeguard blocked: You cannot revoke your own admin role while you are the last remaining administrator.",
            },
            { status: 400 }
          );
        }
      }

      await adminAuth.setCustomUserClaims(uid, {
        ...(fbUser.customClaims ?? {}),
        admin: payload.isAdmin,
        role: payload.isAdmin ? "admin" : "user",
      });

      await supabase
        .from("users")
        .update({
          role: payload.isAdmin ? "admin" : "user",
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", uid);

      await logAdminAudit({
        actor,
        actionType: payload.isAdmin ? "user.grant_admin" : "user.revoke_admin",
        targetType: "user",
        targetId: uid,
        reason: payload.reason,
      });

      return NextResponse.json({ ok: true, isAdmin: payload.isAdmin });
    }

    if (payload.action === "password_reset") {
      const fbUser = await adminAuth.getUser(uid).catch(() => null);
      if (!fbUser || !fbUser.email) {
        return NextResponse.json({ error: "Firebase user with email not found." }, { status: 404 });
      }
      const hasPassword = fbUser.providerData.some((p) => p.providerId === "password");
      if (!hasPassword) {
        return NextResponse.json(
          { error: "Password reset is unavailable for OAuth-only accounts." },
          { status: 400 }
        );
      }

      const resetLink = await adminAuth.generatePasswordResetLink(fbUser.email);

      // Also trigger Firebase Identity Toolkit OOB email if API key is configured
      const apiKey = process.env.FIREBASE_API_KEY;
      let emailDispatched = false;
      if (apiKey) {
        const res = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ requestType: "PASSWORD_RESET", email: fbUser.email }),
          }
        );
        emailDispatched = res.ok;
      }

      await logAdminAudit({
        actor,
        actionType: "user.password_reset",
        targetType: "user",
        targetId: uid,
        metadata: { emailDispatched },
      });

      return NextResponse.json({ ok: true, resetLink, emailDispatched });
    }

    if (payload.action === "set_password") {
      const fbUser = await adminAuth.getUser(uid).catch(() => null);
      if (!fbUser) {
        return NextResponse.json({ error: "Firebase user not found." }, { status: 404 });
      }
      const hasPassword = fbUser.providerData.some((p) => p.providerId === "password");
      if (!hasPassword) {
        return NextResponse.json(
          { error: "Setting password is only supported for email/password accounts." },
          { status: 400 }
        );
      }

      await adminAuth.updateUser(uid, { password: payload.newPassword });
      await adminAuth.revokeRefreshTokens(uid);

      await logAdminAudit({
        actor,
        actionType: "user.set_password",
        targetType: "user",
        targetId: uid,
        reason: payload.reason,
      });

      return NextResponse.json({ ok: true });
    }

    if (payload.action === "moderate_profile") {
      const avatarVal = payload.avatar_url ? payload.avatar_url : null;
      const usernameVal =
        payload.username === "" || payload.username === undefined ? null : payload.username;

      const { data: prev } = await supabase
        .from("users")
        .select("avatar_url")
        .eq("user_id", uid)
        .maybeSingle();

      const { error: dbErr } = await supabase
        .from("users")
        .update({
          name: payload.name.trim(),
          username: usernameVal,
          bio: payload.bio ?? "",
          avatar_url: avatarVal,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", uid);

      if (dbErr) {
        const msg = dbErr.message.includes("duplicate")
          ? "That username is already taken."
          : dbErr.message;
        return NextResponse.json({ error: msg }, { status: 400 });
      }

      // Sync denormalized author fields on posts and comments
      const authorSync = { author_name: payload.name.trim(), author_avatar: avatarVal };
      await Promise.all([
        supabase.from("social_posts").update(authorSync).eq("author_id", uid),
        supabase.from("social_comments").update(authorSync).eq("author_id", uid),
      ]);

      // Firebase Auth photoURL only accepts HTTP(S); never write preset:<id> into it
      const isHttp = avatarVal ? /^https?:\/\//i.test(avatarVal) : false;
      await adminAuth
        .updateUser(uid, {
          displayName: payload.name.trim(),
          photoURL: isHttp ? avatarVal : null,
        })
        .catch(() => null);

      // Clean up replaced Appwrite avatar file
      if (prev?.avatar_url && prev.avatar_url !== avatarVal && /\/storage\/buckets\//.test(prev.avatar_url)) {
        await deleteFromAppwriteByUrl(prev.avatar_url).catch(() => false);
      }

      await logAdminAudit({
        actor,
        actionType: "user.moderate_profile",
        targetType: "user",
        targetId: uid,
        reason: payload.reason,
        metadata: { name: payload.name, username: usernameVal },
      });

      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}
