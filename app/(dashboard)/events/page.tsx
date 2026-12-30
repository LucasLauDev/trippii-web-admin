"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw, Edit3, Eye, EyeOff, CalendarDays } from "lucide-react";
import { SARAWAK_TOWNS, TOWN_MAP } from "@/lib/constants/sarawak";
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  LoadingBlock,
  PageHeader,
} from "@/components/ui/Primitives";
import { PlaceFormModal, type PlaceRecord } from "@/components/places/PlaceFormModal";
import { formatDateTime, getEventStatus } from "@/lib/utils";

export default function EventsPage() {
  const [items, setItems] = useState<PlaceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("all"); // all | upcoming | ongoing | ended
  const [townId, setTownId] = useState("all");
  const [publishStatus, setPublishStatus] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PlaceRecord | null>(null);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        category: "events",
        town_id: townId,
        publish_status: publishStatus,
      });
      const res = await fetch(`/api/admin/places?${params}`, {
        credentials: "include",
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load events.");
      setItems(json.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load events.");
    } finally {
      setLoading(false);
    }
  }, [townId, publishStatus]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  async function togglePublish(ev: PlaceRecord) {
    try {
      const res = await fetch(`/api/admin/places/${encodeURIComponent(ev.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ is_published: !ev.is_published }),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error || "Failed to update.");
      }
      await loadEvents();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed.");
    }
  }

  const filtered = items.filter((ev) => {
    if (statusFilter === "all") return true;
    return getEventStatus(ev.event_start, ev.event_end) === statusFilter;
  });

  return (
    <div>
      <PageHeader
        title="Events Management"
        description="Manage Sarawak festivals and events (public.places where category = 'events')."
        actions={
          <>
            <Button variant="secondary" onClick={loadEvents} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" /> Create Event
            </Button>
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadEvents} />}

      <Card className="p-4 mb-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="all">All Event Statuses</option>
            <option value="upcoming">Upcoming</option>
            <option value="ongoing">Ongoing</option>
            <option value="ended">Ended</option>
          </select>
          <select
            value={townId}
            onChange={(e) => setTownId(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="all">All Towns</option>
            {SARAWAK_TOWNS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <select
            value={publishStatus}
            onChange={(e) => setPublishStatus(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="all">All Publish States</option>
            <option value="published">Published</option>
            <option value="unpublished">Unpublished</option>
          </select>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <LoadingBlock label="Loading events..." />
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            <CalendarDays className="h-8 w-8 mx-auto text-slate-300 mb-2" />
            No events found for the selected filters.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((ev) => {
              const st = getEventStatus(ev.event_start, ev.event_end);
              const town = TOWN_MAP.get(ev.town_id);
              return (
                <div
                  key={ev.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    {ev.image_url ? (
                      <img
                        src={ev.image_url}
                        alt={ev.name}
                        className="h-16 w-24 rounded-lg object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="h-16 w-24 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                        <CalendarDays className="h-6 w-6 text-amber-500" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold text-slate-900">{ev.name}</h3>
                        <Badge
                          variant={
                            st === "ongoing"
                              ? "green"
                              : st === "upcoming"
                                ? "blue"
                                : st === "ended"
                                  ? "slate"
                                  : "amber"
                          }
                        >
                          {st}
                        </Badge>
                        {ev.is_published === false && <Badge variant="amber">Draft</Badge>}
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {town?.name ?? ev.town_id} &bull; {ev.location}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        {formatDateTime(ev.event_start)} &rarr; {formatDateTime(ev.event_end)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setEditing(ev);
                        setModalOpen(true);
                      }}
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => togglePublish(ev)}>
                      {ev.is_published !== false ? (
                        <EyeOff className="h-3.5 w-3.5 text-amber-700" />
                      ) : (
                        <Eye className="h-3.5 w-3.5 text-emerald-700" />
                      )}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <PlaceFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={loadEvents}
        editing={editing}
        eventMode
      />
    </div>
  );
}
