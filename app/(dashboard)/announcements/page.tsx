"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Megaphone, Send, Users, Smartphone, RefreshCw, CheckCircle2 } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  LoadingBlock,
  PageHeader,
} from "@/components/ui/Primitives";
import { formatDateTime } from "@/lib/utils";
import { UserAvatar } from "@/components/ui/UserAvatar";

interface AnnouncementHistoryItem {
  batchId: string;
  title: string;
  body: string;
  senderName: string;
  senderUid: string | null;
  createdAt: string;
  recipientCount: number;
  readCount: number;
}

export default function AnnouncementsPage() {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<"all_registered" | "specific">("all_registered");
  const [specificInput, setSpecificInput] = useState("");

  const [preview, setPreview] = useState<{
    estimatedRecipients: number;
    activeFcmRecipients: number;
  } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const [sending, setSending] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [history, setHistory] = useState<AnnouncementHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await fetch("/api/admin/announcements", {
        credentials: "include",
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load history.");
      setHistory(json.history);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load history.");
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const refreshPreview = useCallback(async () => {
    setPreviewLoading(true);
    try {
      const targetIdentifiers = specificInput
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch("/api/admin/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          title: title || "Preview",
          body: body || "Preview",
          audience,
          targetIdentifiers,
          preview: true,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setPreview({
          estimatedRecipients: json.estimatedRecipients,
          activeFcmRecipients: json.activeFcmRecipients,
        });
      }
    } finally {
      setPreviewLoading(false);
    }
  }, [audience, specificInput, title, body]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    const timer = setTimeout(() => {
      refreshPreview();
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audience, specificInput]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (
      !confirm(
        `Send announcement "${title}" to ${preview?.estimatedRecipients ?? "selected"} recipient(s) via Supabase + FCM push?`
      )
    ) {
      return;
    }

    setSending(true);
    try {
      const targetIdentifiers = specificInput
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch("/api/admin/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          audience,
          targetIdentifiers,
          preview: false,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to send announcement.");
      setSuccessMsg(
        `Announcement dispatched to ${json.recipientCount} user(s) (${json.activeFcmRecipients} with active FCM push tokens).`
      );
      setTitle("");
      setBody("");
      setSpecificInput("");
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Announcements & Push Notifications"
        description="Broadcast in-app notifications and FCM pushes via Supabase public.notifications."
        actions={
          <Button variant="secondary" onClick={loadHistory} disabled={historyLoading}>
            <RefreshCw className={`h-4 w-4 ${historyLoading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        }
      />

      {error && <ErrorBanner message={error} />}
      {successMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 mb-4 flex items-center gap-2 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        {/* Composer */}
        <Card className="p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-slate-900 mb-4 flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-emerald-700" /> Compose Announcement
          </h2>
          <form onSubmit={handleSend} className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <label className="font-medium text-slate-700">Notification Title *</label>
                <span className={title.length > 65 ? "text-amber-600" : "text-slate-400"}>
                  {title.length}/120 (recommended &le; 65)
                </span>
              </div>
              <input
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Rainforest World Music Festival 2026 Tickets Open!"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label className="font-medium text-slate-700">Message Body *</label>
                <span className={body.length > 180 ? "text-amber-600" : "text-slate-400"}>
                  {body.length}/500 (recommended &le; 180 for push)
                </span>
              </div>
              <textarea
                required
                maxLength={500}
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write a concise update for Sarawak travellers..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Target Audience
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label
                  className={`p-3 rounded-xl border text-sm cursor-pointer flex items-center gap-2 ${
                    audience === "all_registered"
                      ? "border-emerald-600 bg-emerald-50/50 text-emerald-950"
                      : "border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  <input
                    type="radio"
                    name="audience"
                    checked={audience === "all_registered"}
                    onChange={() => setAudience("all_registered")}
                  />
                  <div>
                    <p className="font-medium">All Registered Users</p>
                    <p className="text-xs text-slate-500">Excludes sample &amp; disabled accounts</p>
                  </div>
                </label>
                <label
                  className={`p-3 rounded-xl border text-sm cursor-pointer flex items-center gap-2 ${
                    audience === "specific"
                      ? "border-emerald-600 bg-emerald-50/50 text-emerald-950"
                      : "border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  <input
                    type="radio"
                    name="audience"
                    checked={audience === "specific"}
                    onChange={() => setAudience("specific")}
                  />
                  <div>
                    <p className="font-medium">Specific User(s)</p>
                    <p className="text-xs text-slate-500">By username, email, or UID</p>
                  </div>
                </label>
              </div>
            </div>

            {audience === "specific" && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Target Users (comma or newline separated usernames, emails, or UIDs)
                </label>
                <textarea
                  rows={2}
                  value={specificInput}
                  onChange={(e) => setSpecificInput(e.target.value)}
                  placeholder="e.g. jane@example.com, sarawak_explorer"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>
            )}

            <div className="flex justify-end pt-2">
              <Button type="submit" disabled={sending || !title.trim() || !body.trim()}>
                <Send className="h-4 w-4" />
                {sending ? "Dispatching..." : "Send Announcement"}
              </Button>
            </div>
          </form>
        </Card>

        {/* Live Reach & Push Preview */}
        <Card className="p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Delivery &amp; Mobile Preview</h2>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 p-3 bg-slate-50">
              <p className="text-xs text-slate-500 flex items-center gap-1">
                <Users className="h-3.5 w-3.5" /> Target Users
              </p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {previewLoading ? "…" : (preview?.estimatedRecipients ?? 0)}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 p-3 bg-emerald-50/60">
              <p className="text-xs text-emerald-800 flex items-center gap-1">
                <Smartphone className="h-3.5 w-3.5" /> Active FCM
              </p>
              <p className="text-2xl font-bold text-emerald-900 mt-1">
                {previewLoading ? "…" : (preview?.activeFcmRecipients ?? 0)}
              </p>
            </div>
          </div>

          {/* Phone notification mock */}
          <div className="rounded-2xl bg-slate-900 p-4 text-white shadow-inner">
            <div className="flex items-center gap-2.5 mb-2">
              <UserAvatar avatarUrl="preset:hornbill" size={32} />
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-semibold text-emerald-400">Trippii</p>
                <p className="text-[10px] text-slate-400">Announcement • now</p>
              </div>
              <Megaphone className="h-4 w-4 text-amber-300" />
            </div>
            <p className="text-sm font-semibold leading-snug">
              {title.trim() || "Announcement Title Preview"}
            </p>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
              {body.trim() || "Your announcement body will appear here on travellers' devices."}
            </p>
          </div>
          <p className="text-[11px] text-slate-500">
            Writing rows with <code className="text-slate-700">type = &apos;announcement&apos;</code>{" "}
            triggers <code className="text-slate-700">trg_dispatch_push_notification</code>.
          </p>
        </Card>
      </div>

      {/* History */}
      <Card className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <h2 className="text-sm font-semibold text-slate-900">Sent Announcements History</h2>
        </div>
        {historyLoading ? (
          <LoadingBlock label="Loading announcement history..." />
        ) : history.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-500">No announcements sent yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Announcement</th>
                  <th className="px-4 py-3">Sender</th>
                  <th className="px-4 py-3">Recipients</th>
                  <th className="px-4 py-3">Read Rate</th>
                  <th className="px-4 py-3">Sent At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((h) => {
                  const pct =
                    h.recipientCount > 0
                      ? Math.round((h.readCount / h.recipientCount) * 100)
                      : 0;
                  return (
                    <tr key={h.batchId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 max-w-md">
                        <p className="font-medium text-slate-900">{h.title}</p>
                        <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">{h.body}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">{h.senderName}</td>
                      <td className="px-4 py-3">
                        <Badge variant="blue">{h.recipientCount} users</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="green">
                          {h.readCount}/{h.recipientCount} ({pct}%)
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTime(h.createdAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
