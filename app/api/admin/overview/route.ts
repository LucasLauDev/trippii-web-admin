import { NextResponse } from "next/server";
import { verifyAdminRequest, handleApiError } from "@/lib/auth/server";
import { getFirebaseAdminAuth } from "@/lib/firebase/admin";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getEventStatus, isSampleEmail } from "@/lib/utils";

export async function GET(request: Request) {
  try {
    await verifyAdminRequest(request);
    const adminAuth = getFirebaseAdminAuth();
    const supabase = getSupabaseAdmin();

    const [
      fbList,
      dbUsersRes,
      placesRes,
      stampsRes,
      userStampsRes,
      postsRes,
      commentsRes,
      itinerariesRes,
      announcementsRes,
      auditLogsRes,
    ] = await Promise.all([
      adminAuth.listUsers(1000),
      supabase.from("users").select("user_id, gmail, is_disabled"),
      supabase
        .from("places")
        .select("id, place_kind, category, is_published, event_start, event_end"),
      supabase.from("stamps").select("id, is_published"),
      supabase.from("user_stamps").select("id", { count: "exact", head: true }),
      supabase.from("social_posts").select("id, is_hidden"),
      supabase.from("social_comments").select("id, is_hidden"),
      supabase
        .from("itineraries")
        .select("id", { count: "exact", head: true })
        .eq("is_public", true),
      supabase
        .from("notifications")
        .select("id, title, body, target_id, actor_name, is_read, created_at")
        .eq("type", "announcement")
        .order("created_at", { ascending: false })
        .limit(200),
      supabase
        .from("admin_audit_logs")
        .select("id, admin_email, action_type, target_type, target_id, reason, created_at")
        .order("created_at", { ascending: false })
        .limit(8),
    ]);

    const fbUsers = fbList.users;
    const activeUsers = fbUsers.filter((u) => !u.disabled).length;
    const disabledUsers = fbUsers.filter((u) => u.disabled).length;
    const dbUsers = dbUsersRes.data ?? [];
    const fbUidSet = new Set(fbUsers.map((u) => u.uid));
    const sampleProfiles = dbUsers.filter(
      (u) => !fbUidSet.has(u.user_id) || isSampleEmail(u.gmail)
    ).length;

    const places = placesRes.data ?? [];
    const placesByKind = {
      listing: places.filter((p) => p.place_kind === "listing").length,
      city_landmark: places.filter((p) => p.place_kind === "city_landmark").length,
      regional_landmark: places.filter((p) => p.place_kind === "regional_landmark").length,
    };
    const publishedPlaces = places.filter((p) => p.is_published !== false).length;
    const unpublishedPlaces = places.length - publishedPlaces;

    const now = new Date();
    const events = places.filter((p) => p.category === "events");
    const ongoingEvents = events.filter(
      (e) => getEventStatus(e.event_start, e.event_end, now) === "ongoing"
    ).length;
    const upcomingEvents = events.filter(
      (e) => getEventStatus(e.event_start, e.event_end, now) === "upcoming"
    ).length;

    const stamps = stampsRes.data ?? [];
    const publishedStamps = stamps.filter((s) => s.is_published !== false).length;

    const posts = postsRes.data ?? [];
    const visiblePosts = posts.filter((p) => !p.is_hidden).length;
    const hiddenPosts = posts.length - visiblePosts;

    const comments = commentsRes.data ?? [];
    const visibleComments = comments.filter((c) => !c.is_hidden).length;
    const hiddenComments = comments.length - visibleComments;

    // Group recent announcements by target_id (batch id) or title+minute
    const annRows = announcementsRes.data ?? [];
    const batchMap = new Map<
      string,
      {
        batchId: string;
        title: string;
        body: string;
        sender: string;
        createdAt: string;
        recipientCount: number;
        readCount: number;
      }
    >();
    for (const row of annRows) {
      const key =
        row.target_id || `${row.title}::${String(row.created_at).slice(0, 16)}`;
      const existing = batchMap.get(key);
      if (existing) {
        existing.recipientCount += 1;
        if (row.is_read) existing.readCount += 1;
      } else {
        batchMap.set(key, {
          batchId: key,
          title: row.title,
          body: row.body,
          sender: row.actor_name ?? "Admin",
          createdAt: row.created_at,
          recipientCount: 1,
          readCount: row.is_read ? 1 : 0,
        });
      }
    }

    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      kpis: {
        users: {
          totalRegistered: fbUsers.length,
          active: activeUsers,
          disabled: disabledUsers,
          sampleProfiles,
        },
        places: {
          total: places.length,
          published: publishedPlaces,
          unpublished: unpublishedPlaces,
          byKind: placesByKind,
        },
        events: {
          total: events.length,
          ongoing: ongoingEvents,
          upcoming: upcomingEvents,
        },
        stamps: {
          total: stamps.length,
          published: publishedStamps,
          totalEarned: userStampsRes.count ?? 0,
        },
        social: {
          postsTotal: posts.length,
          postsVisible: visiblePosts,
          postsHidden: hiddenPosts,
          commentsTotal: comments.length,
          commentsVisible: visibleComments,
          commentsHidden: hiddenComments,
        },
        itineraries: {
          publicCount: itinerariesRes.count ?? 0,
        },
        announcements: {
          recentBatchesCount: batchMap.size,
        },
      },
      recentAnnouncements: Array.from(batchMap.values()).slice(0, 5),
      recentAuditLogs: auditLogsRes.data ?? [],
    });
  } catch (err) {
    return handleApiError(err);
  }
}
