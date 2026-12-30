import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { getFirebaseAdminAuth } from "@/lib/firebase/admin";
import {
  ADMIN_SESSION_COOKIE,
  SESSION_MAX_AGE_MS,
  getAdminAllowlist,
  handleApiError,
  isDecodedTokenAdmin,
  verifyAdminRequest,
} from "@/lib/auth/server";

const sessionBodySchema = z.object({
  idToken: z.string().min(10),
});

export async function GET(request: Request) {
  try {
    const actor = await verifyAdminRequest(request);
    return NextResponse.json({ admin: actor });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const json = await request.json();
    const parsed = sessionBodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: "Missing or invalid idToken." }, { status: 400 });
    }

    const adminAuth = getFirebaseAdminAuth();
    const decoded = await adminAuth.verifyIdToken(parsed.data.idToken, true);

    if (!isDecodedTokenAdmin(decoded)) {
      return NextResponse.json(
        {
          error:
            "Unauthorized: This account does not have the admin role. Standard traveller accounts cannot access the admin dashboard.",
        },
        { status: 403 }
      );
    }

    // If user entered via bootstrap ADMIN_ALLOWLIST_EMAILS without custom claim yet, sync claim
    const email = (decoded.email ?? "").toLowerCase();
    if (decoded.admin !== true && email && getAdminAllowlist().has(email)) {
      const userRecord = await adminAuth.getUser(decoded.uid);
      await adminAuth.setCustomUserClaims(decoded.uid, {
        ...(userRecord.customClaims ?? {}),
        admin: true,
        role: "admin",
      });
    }

    const sessionCookie = await adminAuth.createSessionCookie(parsed.data.idToken, {
      expiresIn: SESSION_MAX_AGE_MS,
    });

    const cookieStore = await cookies();
    cookieStore.set(ADMIN_SESSION_COOKIE, sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: Math.floor(SESSION_MAX_AGE_MS / 1000),
    });

    return NextResponse.json({
      admin: {
        uid: decoded.uid,
        email: decoded.email ?? "",
        name: decoded.name ?? decoded.email ?? "Admin",
        picture: decoded.picture,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE() {
  try {
    const cookieStore = await cookies();
    cookieStore.set(ADMIN_SESSION_COOKIE, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
