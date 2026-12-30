"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Search, RefreshCw, Route, EyeOff, Trash2, Users, Calendar } from "lucide-react";
import { SARAWAK_TOWNS, TOWN_MAP } from "@/lib/constants/sarawak";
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
import { UserAvatar } from "@/components/ui/UserAvatar";
import { formatMinutes } from "@/lib/trip-link";

interface ItineraryRow {
  id: string;
  owner_id: string;
  name: string;
  days: number;
  start_date: string | null;
  end_date: string | null;
  cover_image_url: string | null;
  destination_ids: string[];
  stops: unknown[];
  is_public: boolean;
  created_at: string;
  updated_at: string;
  owner: { user_id: string; name: string; username: string | null; gmail: string; avatar_url?: string | null };
  collaborators: { user_id: string; name: string; avatar_url?: string | null }[];
  resolvedStops: {
    id?: string;
    listingId: string;
    day: number | null;
    arrivalMinutes?: number;
    stayMinutes?: number;
    note?: string;
    placeName: string | null;
  }[];
  linkedPosts: {
    id: string;
    author_name: string;
    caption: string;
    is_hidden: boolean;
    created_at: string;
  }[];
}

export default function ItinerariesPage() {
  const [items, setItems] = useState<ItineraryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState("");
  const [townId, setTownId] = useState("all");
  const [selected, setSelected] = useState<ItineraryRow | null>(null);
  const [linkedAction, setLinkedAction] = useState<"keep" | "unlink" | "hide">("unlink");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const loadItineraries = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ town_id: townId });
      if (q.trim()) params.set("q", q.trim());
      const res = await fetch(`/api/admin/itineraries?${params}`, {
        credentials: "include",
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load itineraries.");
      setItems(json.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load itineraries.");
    } finally {
      setLoading(false);
    }
  }, [q, townId]);

  useEffect(() => {
    loadItineraries();
  }, [loadItineraries]);

  async function handleTakedown(it: ItineraryRow) {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/itineraries/${encodeURIComponent(it.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "takedown",
          linkedPostsAction: linkedAction,
          reason: reason.trim() || undefined,
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Takedown failed.");
      setSelected(null);
      setReason("");
      await loadItineraries();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Takedown failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(it: ItineraryRow) {
    if (!confirm(`Permanently delete public itinerary "${it.name}"? This cannot be undone.`)) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/itineraries/${encodeURIComponent(it.id)}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error((await res.json()).error || "Delete failed.");
      setSelected(null);
      await loadItineraries();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Public Itinerary Supervision"
        description="Inspect, unpublish, or remove traveller-shared public itineraries."
        actions={
          <Button variant="secondary" onClick={loadItineraries} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadItineraries} />}

      <Card className="p-4 mb-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search itinerary title, owner, or destination..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <select
            value={townId}
            onChange={(e) => setTownId(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="all">All Destination Towns</option>
            {SARAWAK_TOWNS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <LoadingBlock label="Loading public itineraries..." />
        ) : items.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            <Route className="h-8 w-8 mx-auto text-slate-300 mb-2" />
            No public itineraries found.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((it) => (
              <div
                key={it.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  {it.cover_image_url ? (
                    <img
                      src={it.cover_image_url}
                      alt={it.name}
                      className="h-16 w-24 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="h-16 w-24 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center shrink-0">
                      <Route className="h-6 w-6 text-indigo-500" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-semibold text-slate-900">{it.name}</h3>
                      <Badge variant="blue">{it.days} days</Badge>
                      {it.linkedPosts.length > 0 && (
                        <Badge variant="purple">{it.linkedPosts.length} linked post(s)</Badge>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 flex items-center gap-1.5">
                      <span className="flex -space-x-2">
                        <UserAvatar avatarUrl={it.owner.avatar_url} seed={it.owner.user_id} name={it.owner.name} size={22} className="ring-2 ring-white" />
                        {it.collaborators.slice(0, 2).map((c) => (
                          <UserAvatar key={c.user_id} avatarUrl={c.avatar_url} seed={c.user_id} name={c.name} size={22} className="ring-2 ring-white" />
                        ))}
                      </span>
                      <span>
                        Owner: <span className="font-medium">{it.owner.name}</span>
                        {it.collaborators.length > 0 && <> • +{it.collaborators.length}</>}
                      </span>
                    </p>
                    <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                      {(it.destination_ids ?? []).map((d) => (
                        <Badge key={d} variant="slate">
                          {TOWN_MAP.get(d)?.name ?? d}
                        </Badge>
                      ))}
                      <span className="text-[11px] text-slate-400 ml-1">
                        Updated {formatDateTime(it.updated_at)}
                      </span>
                    </div>
                  </div>
                </div>
                <Button size="sm" variant="secondary" onClick={() => setSelected(it)}>
                  Inspect
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.name ?? "Itinerary"}
        subtitle={selected ? `ID: ${selected.id} • Owner: ${selected.owner.name}` : undefined}
        maxWidth="max-w-3xl"
      >
        {selected && (
          <div className="space-y-5">
            {selected.cover_image_url && (
              <img
                src={selected.cover_image_url}
                alt={selected.name}
                className="w-full h-44 object-cover rounded-xl border border-slate-200"
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-slate-500 flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" /> Date Range
                </p>
                <p className="font-semibold text-slate-900 mt-1">
                  {selected.start_date
                    ? `${formatDate(selected.start_date)} → ${formatDate(selected.end_date)} (${selected.days}d)`
                    : `Dates open · ${selected.days} days`}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-slate-500 flex items-center gap-1">
                  <Users className="h-3.5 w-3.5" /> Collaborators
                </p>
                <p className="font-semibold text-slate-900 mt-1">
                  {selected.collaborators.length > 0
                    ? selected.collaborators.map((c) => c.name).join(", ")
                    : "None"}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-slate-500">Linked Social Posts</p>
                <p className="font-semibold text-slate-900 mt-1">
                  {selected.linkedPosts.length} post(s)
                </p>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">
                Day-by-Day Stops ({Array.isArray(selected.resolvedStops) ? selected.resolvedStops.length : 0})
              </h3>
              <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {Array.from(new Set((selected.resolvedStops ?? []).map((s) => s.day))).sort((a, b) => (a ?? 999) - (b ?? 999)).map((day) => (
                  <div key={String(day)} className="p-3">
                    <p className="text-xs font-semibold text-slate-700 mb-1.5">{day ? `Day ${day}` : "Unscheduled"}</p>
                    <ul className="space-y-1">
                      {selected.resolvedStops.filter((s) => s.day === day).map((s, i) => (
                        <li key={s.id ?? i} className="text-xs text-slate-600 flex flex-wrap gap-x-2">
                          {s.arrivalMinutes !== undefined && <span className="font-mono text-slate-500">{formatMinutes(s.arrivalMinutes)}</span>}
                          <span className="font-medium text-slate-800">{s.placeName ?? s.listingId}</span>
                          <span className="text-slate-400">{s.stayMinutes ?? 60} min</span>
                          {s.note && <span className="italic">“{s.note}”</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                {(selected.resolvedStops ?? []).length === 0 && <p className="p-3 text-xs text-slate-500">No stops.</p>}
              </div>
            </div>

            {/* Takedown Panel */}
            <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/70 space-y-3">
              <h3 className="text-sm font-semibold text-amber-950">Moderation Actions</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-amber-900 mb-1">
                    Linked Social Posts Action
                  </label>
                  <select
                    value={linkedAction}
                    onChange={(e) =>
                      setLinkedAction(e.target.value as "keep" | "unlink" | "hide")
                    }
                    className="w-full px-3 py-1.5 rounded-lg border border-amber-300 text-xs bg-white"
                  >
                    <option value="unlink">Unlink from referencing posts</option>
                    <option value="hide">Hide referencing posts</option>
                    <option value="keep">Keep referencing posts as-is</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-amber-900 mb-1">
                    Reason (recorded in audit log)
                  </label>
                  <input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Optional moderation note..."
                    className="w-full px-3 py-1.5 rounded-lg border border-amber-300 text-xs bg-white"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => handleTakedown(selected)}
                >
                  <EyeOff className="h-3.5 w-3.5" /> Take Down (Set Private)
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={busy}
                  onClick={() => handleDelete(selected)}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete Permanently
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
