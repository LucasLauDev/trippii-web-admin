"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Search,
  RefreshCw,
  Shield,
  ShieldOff,
  Ban,
  CheckCircle2,
  KeyRound,
  UserCog,
  Copy,
  Check,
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
import { formatDate, formatDateTime } from "@/lib/utils";
import { useAdminAuth } from "@/components/auth/AdminAuthProvider";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { AVATAR_PRESETS } from "@/lib/constants/sarawak";

interface UserRow {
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

interface UserDetail extends UserRow {
  hasPasswordProvider: boolean;
  emailVerified: boolean;
  counts: {
    savedPlaces: number;
    itineraries: number;
    posts: number;
    comments: number;
    earnedStamps: number;
    fcmTokens: number;
  };
}

export default function UsersPage() {
  const { admin: currentAdmin } = useAdminAuth();
  const [items, setItems] = useState<UserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState({
    totalAll: 0,
    registered: 0,
    sample: 0,
    admins: 0,
    disabled: 0,
  });
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [role, setRole] = useState("all");
  const [accountType, setAccountType] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Detail modal state
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Profile moderation fields
  const [editName, setEditName] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editBio, setEditBio] = useState("");
  const [editAvatar, setEditAvatar] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetLink, setResetLink] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "20",
        status,
        role,
        accountType,
      });
      if (q.trim()) params.set("q", q.trim());
      const res = await fetch(`/api/admin/users?${params}`, {
        credentials: "include",
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load users.");
      setItems(json.items);
      setTotal(json.total);
      setSummary(json.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, [page, q, status, role, accountType]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const openDetail = useCallback(async (uid: string) => {
    setSelectedUid(uid);
    setDetail(null);
    setDetailLoading(true);
    setActionMsg(null);
    setActionErr(null);
    setResetLink(null);
    setNewPassword("");
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(uid)}`, {
        credentials: "include",
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load user details.");
      const u = json.user as UserDetail;
      setDetail(u);
      setEditName(u.name);
      setEditUsername(u.username ?? "");
      setEditBio(u.bio ?? "");
      setEditAvatar(u.avatarUrl ?? "");
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : "Failed to load details.");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  async function runUserAction(payload: Record<string, unknown>, successText: string) {
    if (!selectedUid) return;
    setBusy(true);
    setActionErr(null);
    setActionMsg(null);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(selectedUid)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Action failed.");
      if (json.resetLink) setResetLink(json.resetLink);
      setActionMsg(successText);
      await Promise.all([openDetail(selectedUid), loadUsers()]);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / 20));

  return (
    <div>
      <PageHeader
        title="User Management"
        description="Firebase Auth accounts merged with Supabase traveller profiles."
        actions={
          <Button variant="secondary" onClick={loadUsers} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3 mb-5">
        {[
          { label: "Total Records", value: summary.totalAll },
          { label: "Registered (Firebase)", value: summary.registered },
          { label: "Sample / DB-Only", value: summary.sample },
          { label: "Admins", value: summary.admins },
          { label: "Disabled", value: summary.disabled },
        ].map((s) => (
          <Card key={s.label} className="p-3.5">
            <p className="text-xs text-slate-500">{s.label}</p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">{s.value}</p>
          </Card>
        ))}
      </div>

      {error && <ErrorBanner message={error} onRetry={loadUsers} />}

      {/* Filters */}
      <Card className="p-4 mb-4">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <div className="md:col-span-2 relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, username, email, or UID..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>
          <select
            value={accountType}
            onChange={(e) => {
              setAccountType(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="all">All Account Types</option>
            <option value="registered">Registered (Firebase)</option>
            <option value="sample">Sample / DB-Only</option>
          </select>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="disabled">Disabled</option>
          </select>
          <select
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="all">All Roles</option>
            <option value="admin">Admins Only</option>
            <option value="user">Travellers Only</option>
          </select>
        </div>
      </Card>

      {/* Users Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <LoadingBlock label="Loading users..." />
        ) : items.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-500">No users match your filters.</p>
        ) : (
          <>
          <div className="md:hidden divide-y divide-slate-100">
            {items.map((u) => (
              <button
                key={u.uid}
                onClick={() => openDetail(u.uid)}
                className="w-full text-left p-3.5 flex items-center gap-3 active:bg-slate-50"
              >
                <UserAvatar avatarUrl={u.avatarUrl} seed={u.uid} name={u.name} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-900 truncate">{u.name}</p>
                  <p className="text-xs text-slate-500 truncate">{u.email || u.uid}</p>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {u.accountType === "sample" && <Badge variant="amber">Sample</Badge>}
                    {u.isAdmin && <Badge variant="purple">Admin</Badge>}
                    {u.disabled ? <Badge variant="red">Disabled</Badge> : <Badge variant="green">Active</Badge>}
                  </div>
                </div>
              </button>
            ))}
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Type / Providers</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Last Sign-In</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((u) => (
                  <tr key={u.uid} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <UserAvatar avatarUrl={u.avatarUrl} seed={u.uid} name={u.name} size={36} />
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 truncate">
                            {u.name}{" "}
                            {u.username && (
                              <span className="text-xs font-normal text-slate-400">
                                @{u.username}
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-500 truncate">{u.email || u.uid}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {u.accountType === "sample" ? (
                          <Badge variant="amber">Sample / DB-Only</Badge>
                        ) : u.providers.length > 0 ? (
                          u.providers.map((p) => (
                            <Badge key={p} variant="slate">
                              {p.replace(".com", "")}
                            </Badge>
                          ))
                        ) : (
                          <Badge variant="slate">Firebase</Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {u.isAdmin ? (
                        <Badge variant="purple">Admin</Badge>
                      ) : (
                        <Badge variant="slate">Traveller</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {u.disabled ? (
                        <Badge variant="red">Disabled</Badge>
                      ) : (
                        <Badge variant="green">Active</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {u.lastSignInTime ? formatDateTime(u.lastSignInTime) : formatDate(u.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button size="sm" variant="secondary" onClick={() => openDetail(u.uid)}>
                        Inspect
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing {items.length} of {total} users (Page {page} of {totalPages})
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </Card>

      {/* User Detail & Moderation Modal */}
      <Modal
        open={Boolean(selectedUid)}
        onClose={() => setSelectedUid(null)}
        title={detail ? detail.name : "User Details"}
        subtitle={detail ? `UID: ${detail.uid}` : undefined}
        maxWidth="max-w-3xl"
      >
        {detailLoading ? (
          <LoadingBlock label="Loading user activity & Firebase account..." />
        ) : detail ? (
          <div className="space-y-6">
            {actionErr && <ErrorBanner message={actionErr} />}
            {actionMsg && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800">
                {actionMsg}
              </div>
            )}

            <div className="flex items-center gap-3">
              <UserAvatar avatarUrl={detail.avatarUrl} seed={detail.uid} name={detail.name} size={56} />
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 truncate">{detail.name}</p>
                <p className="text-xs text-slate-500 truncate">{detail.email}</p>
              </div>
            </div>

            {/* Activity Counts */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
              {[
                { label: "Saved Places", value: detail.counts.savedPlaces },
                { label: "Itineraries", value: detail.counts.itineraries },
                { label: "Posts", value: detail.counts.posts },
                { label: "Comments", value: detail.counts.comments },
                { label: "Stamps", value: detail.counts.earnedStamps },
                { label: "FCM Tokens", value: detail.counts.fcmTokens },
              ].map((c) => (
                <div
                  key={c.label}
                  className="rounded-lg border border-slate-200 p-2.5 text-center bg-slate-50"
                >
                  <p className="text-lg font-bold text-slate-900">{c.value}</p>
                  <p className="text-[11px] text-slate-500">{c.label}</p>
                </div>
              ))}
            </div>

            {/* Account Controls */}
            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Account & Role Controls</h3>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant={detail.disabled ? "primary" : "danger"}
                  disabled={busy || detail.uid === currentAdmin?.uid}
                  onClick={() =>
                    runUserAction(
                      { action: "toggle_disable", disabled: !detail.disabled },
                      detail.disabled ? "User account re-enabled." : "User account disabled."
                    )
                  }
                >
                  {detail.disabled ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Re-enable Account
                    </>
                  ) : (
                    <>
                      <Ban className="h-3.5 w-3.5" /> Disable Account
                    </>
                  )}
                </Button>

                {detail.hasFirebaseAuth && (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() =>
                      runUserAction(
                        { action: "set_admin", isAdmin: !detail.isAdmin },
                        detail.isAdmin
                          ? "Admin role revoked."
                          : "Admin role granted via Firebase custom claims."
                      )
                    }
                  >
                    {detail.isAdmin ? (
                      <>
                        <ShieldOff className="h-3.5 w-3.5" /> Revoke Admin Role
                      </>
                    ) : (
                      <>
                        <Shield className="h-3.5 w-3.5" /> Grant Admin Role
                      </>
                    )}
                  </Button>
                )}
              </div>
              {!detail.hasFirebaseAuth && (
                <p className="text-xs text-amber-700">
                  This is a database-only sample profile without a Firebase Auth record.
                </p>
              )}
            </div>

            {/* Password Controls (Email/Password users only) */}
            {detail.hasFirebaseAuth && (
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                    <KeyRound className="h-4 w-4 text-slate-500" /> Password Management
                  </h3>
                  <Badge variant={detail.hasPasswordProvider ? "green" : "slate"}>
                    {detail.hasPasswordProvider ? "Email/Password" : "OAuth-only"}
                  </Badge>
                </div>

                {detail.hasPasswordProvider ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={() =>
                          runUserAction(
                            { action: "password_reset" },
                            "Password reset email triggered & link generated."
                          )
                        }
                      >
                        Send Password Reset Email
                      </Button>
                    </div>
                    {resetLink && (
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                        <span className="text-xs font-mono text-slate-600 truncate">
                          {resetLink}
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            navigator.clipboard.writeText(resetLink);
                            setCopiedLink(true);
                            setTimeout(() => setCopiedLink(false), 2000);
                          }}
                        >
                          {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        </Button>
                      </div>
                    )}
                    <div className="flex gap-2">
                      <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Or set new password directly (min 6 chars)"
                        className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                      />
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy || newPassword.length < 6}
                        onClick={() =>
                          runUserAction(
                            { action: "set_password", newPassword },
                            "Password updated and active sessions revoked."
                          )
                        }
                      >
                        Set Password
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Disabled for OAuth-only accounts ({detail.providers.join(", ") || "External"}).
                  </p>
                )}
              </div>
            )}

            {/* Profile Moderation */}
            {detail.hasSupabaseProfile && (
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                  <UserCog className="h-4 w-4 text-slate-500" /> Profile Moderation
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Display Name
                    </label>
                    <input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Username
                    </label>
                    <input
                      value={editUsername}
                      onChange={(e) => setEditUsername(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 mb-1">Bio</label>
                    <textarea
                      rows={2}
                      value={editBio}
                      onChange={(e) => setEditBio(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Avatar (preset or HTTPS URL; empty = deterministic default)
                    </label>
                    <div className="flex flex-wrap gap-2 mb-2">
                      {AVATAR_PRESETS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setEditAvatar(p.token)}
                          className={`rounded-full p-0.5 border-2 ${editAvatar === p.token ? "border-emerald-600" : "border-transparent"}`}
                          title={p.label}
                        >
                          <UserAvatar avatarUrl={p.token} size={40} />
                        </button>
                      ))}
                    </div>
                    <input
                      value={editAvatar}
                      onChange={(e) => setEditAvatar(e.target.value)}
                      placeholder="preset:bear or https://..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    disabled={busy || !editName.trim()}
                    onClick={() =>
                      runUserAction(
                        {
                          action: "moderate_profile",
                          name: editName.trim(),
                          username: editUsername.trim() || null,
                          bio: editBio,
                          avatar_url: editAvatar.trim() || null,
                        },
                        "User profile updated."
                      )
                    }
                  >
                    Save Profile Changes
                  </Button>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
