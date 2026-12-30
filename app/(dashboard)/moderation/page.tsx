"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Search,
  RefreshCw,
  Eye,
  EyeOff,
  Trash2,
  Heart,
  MessageSquare,
  MapPin,
  Image as ImageIcon,
  Route,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  LoadingBlock,
  Modal,
  PageHeader,
} from "@/components/ui/Primitives";
import { formatDateTime } from "@/lib/utils";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { decodeTripLink, formatMinutes } from "@/lib/trip-link";

interface CommentRow {
  id: string;
  post_id: string;
  author_id: string;
  author_name: string;
  author_avatar: string | null;
  body: string;
  is_hidden: boolean;
  created_at: string;
}

interface PostRow {
  id: string;
  author_id: string;
  author_name: string;
  author_avatar: string | null;
  caption: string;
  location: string;
  photo_url: string | null;
  itinerary: string | null;
  itinerary_id: string | null;
  is_hidden: boolean;
  created_at: string;
  likesCount: number;
  commentsCount: number;
  comments: CommentRow[];
}

export default function ModerationPage() {
  const [tab, setTab] = useState<"posts" | "comments">("posts");
  const [posts, setPosts] = useState<PostRow[]>([]);
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [hasMedia, setHasMedia] = useState("all");
  const [hasItinerary, setHasItinerary] = useState("all");
  const [selectedPost, setSelectedPost] = useState<PostRow | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ status });
      if (q.trim()) params.set("q", q.trim());
      if (tab === "posts") {
        params.set("hasMedia", hasMedia);
        params.set("hasItinerary", hasItinerary);
        const res = await fetch(`/api/admin/social/posts?${params}`, {
          credentials: "include",
          cache: "no-store",
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load posts.");
        setPosts(json.items);
        if (selectedPost) {
          const updated = (json.items as PostRow[]).find((p) => p.id === selectedPost.id);
          setSelectedPost(updated ?? null);
        }
      } else {
        const res = await fetch(`/api/admin/social/comments?${params}`, {
          credentials: "include",
          cache: "no-store",
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load comments.");
        setComments(json.items);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load content.");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, q, status, hasMedia, hasItinerary]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function togglePostHidden(post: PostRow) {
    try {
      const res = await fetch(`/api/admin/social/posts/${encodeURIComponent(post.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ is_hidden: !post.is_hidden }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Action failed.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    }
  }

  async function deletePost(post: PostRow) {
    if (
      !confirm(
        `Permanently delete post by ${post.author_name}? This will also delete its comments, likes, bookmarks, and Appwrite Storage photo.`
      )
    ) {
      return;
    }
    try {
      const res = await fetch(`/api/admin/social/posts/${encodeURIComponent(post.id)}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error((await res.json()).error || "Delete failed.");
      setSelectedPost(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  }

  async function toggleCommentHidden(comment: CommentRow) {
    try {
      const res = await fetch(`/api/admin/social/comments/${encodeURIComponent(comment.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ is_hidden: !comment.is_hidden }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Action failed.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    }
  }

  async function deleteComment(comment: CommentRow) {
    if (!confirm(`Permanently delete comment by ${comment.author_name}?`)) return;
    try {
      const res = await fetch(`/api/admin/social/comments/${encodeURIComponent(comment.id)}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error((await res.json()).error || "Delete failed.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  }

  return (
    <div>
      <PageHeader
        title="Social Content Moderation"
        description="Post-moderation console: inspect, hide/restore, or permanently remove traveller posts and comments."
        actions={
          <Button variant="secondary" onClick={loadData} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        }
      />

      {/* Tabs */}
      <div className="flex gap-2 mb-4">
        <Button
          variant={tab === "posts" ? "primary" : "secondary"}
          onClick={() => setTab("posts")}
        >
          Posts
        </Button>
        <Button
          variant={tab === "comments" ? "primary" : "secondary"}
          onClick={() => setTab("comments")}
        >
          Comments
        </Button>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadData} />}

      {/* Filters */}
      <Card className="p-4 mb-4">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={
                tab === "posts" ? "Search author, caption, location..." : "Search author or comment..."
              }
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="all">All Moderation States</option>
            <option value="visible">Visible</option>
            <option value="hidden">Hidden</option>
          </select>
          {tab === "posts" && (
            <>
              <select
                value={hasMedia}
                onChange={(e) => setHasMedia(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="all">Any Media</option>
                <option value="yes">With Photo</option>
                <option value="no">Text Only</option>
              </select>
              <select
                value={hasItinerary}
                onChange={(e) => setHasItinerary(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="all">Any Itinerary Attachment</option>
                <option value="yes">Has Itinerary</option>
                <option value="no">No Itinerary</option>
              </select>
            </>
          )}
        </div>
      </Card>

      {/* Content */}
      <Card className="overflow-hidden">
        {loading ? (
          <LoadingBlock label={`Loading ${tab}...`} />
        ) : tab === "posts" ? (
          posts.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">No social posts found.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {posts.map((p) => (
                <div
                  key={p.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <UserAvatar avatarUrl={p.author_avatar} seed={p.author_id} name={p.author_name} size={36} />
                    {p.photo_url ? (
                      <img
                        src={p.photo_url}
                        alt="Post media"
                        className="h-16 w-16 rounded-lg object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="h-16 w-16 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                        <ImageIcon className="h-5 w-5 text-slate-300" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-slate-900">
                          {p.author_name}
                        </span>
                        {p.is_hidden ? (
                          <Badge variant="red">Hidden</Badge>
                        ) : (
                          <Badge variant="green">Visible</Badge>
                        )}
                        {(p.itinerary_id || p.itinerary) && (
                          <Badge variant="purple">
                            <Route className="h-3 w-3" /> Itinerary
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm text-slate-700 line-clamp-2 mt-1">
                        {p.caption || <span className="italic text-slate-400">(No caption)</span>}
                      </p>
                      <div className="flex items-center gap-3 text-xs text-slate-400 mt-1.5 flex-wrap">
                        {p.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" /> {p.location}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Heart className="h-3 w-3" /> {p.likesCount}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare className="h-3 w-3" /> {p.commentsCount}
                        </span>
                        <span>{formatDateTime(p.created_at)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button size="sm" variant="secondary" onClick={() => setSelectedPost(p)}>
                      Inspect
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => togglePostHidden(p)}>
                      {p.is_hidden ? (
                        <Eye className="h-3.5 w-3.5 text-emerald-700" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5 text-amber-700" />
                      )}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => deletePost(p)}>
                      <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : comments.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-500">No comments found.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {comments.map((c) => (
              <div
                key={c.id}
                className="p-4 flex items-start justify-between gap-4 hover:bg-slate-50/70"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm text-slate-900">{c.author_name}</span>
                    {c.is_hidden ? (
                      <Badge variant="red">Hidden</Badge>
                    ) : (
                      <Badge variant="green">Visible</Badge>
                    )}
                    <span className="text-xs font-mono text-slate-400">post:{c.post_id}</span>
                  </div>
                  <p className="text-sm text-slate-700 mt-1">{c.body}</p>
                  <p className="text-xs text-slate-400 mt-1">{formatDateTime(c.created_at)}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button size="sm" variant="secondary" onClick={() => toggleCommentHidden(c)}>
                    {c.is_hidden ? "Restore" : "Hide"}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => deleteComment(c)}>
                    <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Post Detail Modal */}
      <Modal
        open={Boolean(selectedPost)}
        onClose={() => setSelectedPost(null)}
        title={selectedPost ? `Post by ${selectedPost.author_name}` : "Post Details"}
        subtitle={selectedPost ? `Post ID: ${selectedPost.id}` : undefined}
        maxWidth="max-w-3xl"
      >
        {selectedPost && (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <UserAvatar avatarUrl={selectedPost.author_avatar} seed={selectedPost.author_id} name={selectedPost.author_name} size={44} />
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 truncate">{selectedPost.author_name}</p>
                <p className="text-xs font-mono text-slate-400 truncate">{selectedPost.author_id}</p>
              </div>
            </div>
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                {selectedPost.is_hidden ? (
                  <Badge variant="red">Hidden from feed</Badge>
                ) : (
                  <Badge variant="green">Visible in feed</Badge>
                )}
                {selectedPost.location && <Badge variant="slate">{selectedPost.location}</Badge>}
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => togglePostHidden(selectedPost)}
                >
                  {selectedPost.is_hidden ? "Restore Post" : "Hide Post"}
                </Button>
                <Button size="sm" variant="danger" onClick={() => deletePost(selectedPost)}>
                  Delete Permanently
                </Button>
              </div>
            </div>

            {selectedPost.photo_url && (
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950">
                <img
                  src={selectedPost.photo_url}
                  alt="Full resolution post media"
                  className="max-h-96 w-full object-contain mx-auto"
                />
              </div>
            )}

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-sm text-slate-800 whitespace-pre-wrap">
                {selectedPost.caption || "(No caption)"}
              </p>
              <p className="text-xs text-slate-400 mt-2">
                {selectedPost.likesCount} likes &bull; {selectedPost.commentsCount} comments &bull;{" "}
                {formatDateTime(selectedPost.created_at)}
              </p>
            </div>

            {(selectedPost.itinerary_id || selectedPost.itinerary) && (
              <div className="p-3.5 rounded-xl bg-purple-50 border border-purple-200 text-xs text-purple-900">
                <p className="font-semibold mb-1">Attached Itinerary</p>
                {selectedPost.itinerary_id && (
                  <p className="font-mono">Itinerary ID: {selectedPost.itinerary_id}</p>
                )}
                {selectedPost.itinerary && (() => {
                  const trip = decodeTripLink(selectedPost.itinerary);
                  if (!trip) return <p className="mt-1 line-clamp-3 opacity-85 break-all">{selectedPost.itinerary}</p>;
                  return (
                    <div className="mt-1.5 space-y-1">
                      <p className="font-semibold text-sm">{trip.name} • {trip.days} day(s)</p>
                      {trip.stops.map((s, i) => (
                        <p key={i} className="font-mono">
                          {s.day ? `Day ${s.day}` : "Unscheduled"}{s.arrivalMinutes !== null ? ` · ${formatMinutes(s.arrivalMinutes)}` : ""} → {s.listingId}
                        </p>
                      ))}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* Comment Thread */}
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">
                Comment Thread ({selectedPost.comments.length})
              </h3>
              {selectedPost.comments.length === 0 ? (
                <p className="text-xs text-slate-500">No comments on this post.</p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {selectedPost.comments.map((c) => (
                    <div key={c.id} className="p-3 flex items-start justify-between gap-3 bg-white">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <UserAvatar avatarUrl={c.author_avatar} seed={c.author_id} name={c.author_name} size={28} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-slate-900">
                              {c.author_name}
                            </span>
                            {c.is_hidden && <Badge variant="red">Hidden</Badge>}
                            <span className="text-[11px] text-slate-400">
                              {formatDateTime(c.created_at)}
                            </span>
                          </div>
                          <p className="text-sm text-slate-700 mt-0.5 break-words">{c.body}</p>
                        </div>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <Button size="sm" variant="ghost" onClick={() => toggleCommentHidden(c)}>
                          {c.is_hidden ? "Restore" : "Hide"}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => deleteComment(c)}>
                          <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
