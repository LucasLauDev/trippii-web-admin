"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw, Edit3, Archive, RotateCcw, Trash2, Award } from "lucide-react";
import {
  SARAWAK_TOWNS,
  STAMP_METHODS,
  SUPPORTED_STAMP_ICONS,
  TOWN_MAP,
  slugify,
} from "@/lib/constants/sarawak";
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  LoadingBlock,
  Modal,
  PageHeader,
} from "@/components/ui/Primitives";
import { AppwriteImageUploader } from "@/components/media/AppwriteImageUploader";
import { PlaceImage } from "@/components/places/PlaceImage";

interface StampRow {
  id: string;
  name: string;
  town_id: string;
  icon_name: string;
  description: string;
  method: "arrival" | "photo";
  place_id: string | null;
  place_name: string | null;
  image_url: string | null;
  event_start: string | null;
  event_end: string | null;
  is_published: boolean;
  earnedCount: number;
  demoCount: number;
  windowStatus: "upcoming" | "available" | "ended";
}

interface PlaceOption {
  id: string;
  name: string;
  town_id: string;
}

export default function BadgesPage() {
  const [items, setItems] = useState<StampRow[]>([]);
  const [places, setPlaces] = useState<PlaceOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState("");
  const [townId, setTownId] = useState("all");
  const [method, setMethod] = useState("all");
  const [windowFilter, setWindowFilter] = useState("all");

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StampRow | null>(null);
  const [formId, setFormId] = useState("");
  const [formName, setFormName] = useState("");
  const [formTownId, setFormTownId] = useState("kuching");
  const [formIcon, setFormIcon] = useState("air");
  const [formMethod, setFormMethod] = useState<"arrival" | "photo">("arrival");
  const [formDesc, setFormDesc] = useState("");
  const [formPlaceId, setFormPlaceId] = useState("");
  const [formPlaceName, setFormPlaceName] = useState("");
  const [formImage, setFormImage] = useState("");
  const [formStart, setFormStart] = useState("");
  const [formEnd, setFormEnd] = useState("");
  const [formPublished, setFormPublished] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        town_id: townId,
        method,
        window: windowFilter,
      });
      if (q.trim()) params.set("q", q.trim());
      const [stampsRes, placesRes] = await Promise.all([
        fetch(`/api/admin/stamps?${params}`, { credentials: "include", cache: "no-store" }),
        fetch(`/api/admin/places`, { credentials: "include", cache: "no-store" }),
      ]);
      const stampsJson = await stampsRes.json();
      const placesJson = await placesRes.json();
      if (!stampsRes.ok) throw new Error(stampsJson.error || "Failed to load badges.");
      setItems(stampsJson.items);
      if (placesRes.ok) setPlaces(placesJson.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load badges.");
    } finally {
      setLoading(false);
    }
  }, [q, townId, method, windowFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openModal(stamp: StampRow | null) {
    setEditing(stamp);
    setFormErr(null);
    if (stamp) {
      setFormId(stamp.id);
      setFormName(stamp.name);
      setFormTownId(stamp.town_id);
      setFormIcon(stamp.icon_name);
      setFormMethod(stamp.method);
      setFormDesc(stamp.description);
      setFormPlaceId(stamp.place_id ?? "");
      setFormPlaceName(stamp.place_name ?? "");
      setFormImage(stamp.image_url ?? "");
      setFormStart(stamp.event_start ? stamp.event_start.slice(0, 16) : "");
      setFormEnd(stamp.event_end ? stamp.event_end.slice(0, 16) : "");
      setFormPublished(stamp.is_published !== false);
    } else {
      setFormId("");
      setFormName("");
      setFormTownId("kuching");
      setFormIcon("air");
      setFormMethod("arrival");
      setFormDesc("");
      setFormPlaceId("");
      setFormPlaceName("");
      setFormImage("");
      setFormStart("");
      setFormEnd("");
      setFormPublished(true);
    }
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormErr(null);
    try {
      const payload = {
        ...(editing ? {} : { id: formId.trim() }),
        name: formName.trim(),
        town_id: formTownId,
        icon_name: formIcon.trim(),
        description: formDesc.trim(),
        method: formMethod,
        place_id: formPlaceId || null,
        place_name: formPlaceName.trim() || null,
        image_url: formImage.trim() || null,
        event_start: formStart ? new Date(formStart).toISOString() : null,
        event_end: formEnd ? new Date(formEnd).toISOString() : null,
        is_published: formPublished,
      };
      const url = editing
        ? `/api/admin/stamps/${encodeURIComponent(editing.id)}`
        : "/api/admin/stamps";
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save badge.");
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleArchive(stamp: StampRow) {
    try {
      const res = await fetch(`/api/admin/stamps/${encodeURIComponent(stamp.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ is_published: !stamp.is_published }),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error || "Failed to update badge.");
      }
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed.");
    }
  }

  async function handleDelete(stamp: StampRow) {
    if (!confirm(`Delete passport badge "${stamp.name}"?`)) return;
    try {
      const res = await fetch(`/api/admin/stamps/${encodeURIComponent(stamp.id)}`, {
        method: "DELETE",
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Delete failed.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  }

  return (
    <div>
      <PageHeader
        title="Sarawak Passport Badges"
        description="Manage collectible passport stamps, unlock methods, and earned statistics."
        actions={
          <>
            <Button variant="secondary" onClick={loadData} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
            </Button>
            <Button onClick={() => openModal(null)}>
              <Plus className="h-4 w-4" /> Create Badge
            </Button>
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadData} />}

      <Card className="p-4 mb-4">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search badge name, ID, place..."
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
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
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="all">All Methods</option>
            {STAMP_METHODS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
          <select
            value={windowFilter}
            onChange={(e) => setWindowFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="all">All Date Windows</option>
            <option value="available">Available Now</option>
            <option value="upcoming">Upcoming</option>
            <option value="ended">Ended</option>
          </select>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <LoadingBlock label="Loading passport badges..." />
        ) : items.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-500">No passport badges found.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((s) => {
              const town = TOWN_MAP.get(s.town_id);
              return (
                <div
                  key={s.id}
                  className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 hover:bg-slate-50/70"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    {s.image_url || s.place_id ? (
                      <PlaceImage
                        imageUrl={s.image_url}
                        assetPath={s.place_id ? `assets/discover/${s.place_id}.jpg` : null}
                        category="culture"
                        alt={s.name}
                        className="h-14 w-14 rounded-xl border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="h-14 w-14 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-center shrink-0">
                        <Award className="h-6 w-6 text-purple-600" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold text-slate-900">{s.name}</h3>
                        <Badge variant={s.method === "photo" ? "purple" : "blue"}>
                          {s.method}
                        </Badge>
                        <Badge
                          variant={
                            s.windowStatus === "available"
                              ? "green"
                              : s.windowStatus === "upcoming"
                                ? "blue"
                                : "slate"
                          }
                        >
                          {s.windowStatus}
                        </Badge>
                        {s.is_published === false && <Badge variant="amber">Archived</Badge>}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {town?.name ?? s.town_id} &bull; Icon: <code className="text-slate-700">{s.icon_name}</code>
                        {s.place_name && <> &bull; Linked Place: {s.place_name}</>}
                      </p>
                      <p className="text-xs text-slate-600 mt-1 line-clamp-1">{s.description}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <Badge variant="green">{s.earnedCount} earned</Badge>
                    {s.demoCount > 0 && <Badge variant="amber">{s.demoCount} demo/sample</Badge>}
                    <Button size="sm" variant="secondary" onClick={() => openModal(s)}>
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => toggleArchive(s)}
                      title={s.is_published !== false ? "Archive badge" : "Restore badge"}
                    >
                      {s.is_published !== false ? (
                        <Archive className="h-3.5 w-3.5 text-amber-700" />
                      ) : (
                        <RotateCcw className="h-3.5 w-3.5 text-emerald-700" />
                      )}
                    </Button>
                    {s.earnedCount === 0 && (
                      <Button size="sm" variant="ghost" onClick={() => handleDelete(s)}>
                        <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Badge: ${editing.name}` : "Create Passport Badge"}
        subtitle={editing ? `Immutable ID: ${editing.id}` : "Configure Sarawak Passport stamp"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formErr && <ErrorBanner message={formErr} />}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Badge Name *</label>
              <input
                required
                value={formName}
                onChange={(e) => {
                  setFormName(e.target.value);
                  if (!editing && !formId) setFormId(slugify(e.target.value));
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Stable Slug ID * {editing && "(Immutable)"}
              </label>
              <input
                required
                disabled={Boolean(editing)}
                value={formId}
                onChange={(e) => setFormId(slugify(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Town *</label>
              <select
                value={formTownId}
                onChange={(e) => setFormTownId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                {SARAWAK_TOWNS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Unlock Method *</label>
              <select
                value={formMethod}
                onChange={(e) => setFormMethod(e.target.value as "arrival" | "photo")}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                {STAMP_METHODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Mobile App Icon *
              </label>
              <select
                value={formIcon}
                onChange={(e) => setFormIcon(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                {SUPPORTED_STAMP_ICONS.map((ic) => (
                  <option key={ic.value} value={ic.value}>
                    {ic.label} ({ic.value})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Linked Place (optional)
              </label>
              <select
                value={formPlaceId}
                onChange={(e) => {
                  const pid = e.target.value;
                  setFormPlaceId(pid);
                  const found = places.find((p) => p.id === pid);
                  setFormPlaceName(found ? found.name : "");
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="">None</option>
                {places.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.town_id})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Active Window Start (optional)
              </label>
              <input
                type="datetime-local"
                value={formStart}
                onChange={(e) => setFormStart(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Active Window End (optional)
              </label>
              <input
                type="datetime-local"
                value={formEnd}
                onChange={(e) => setFormEnd(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Description *</label>
            <textarea
              required
              rows={3}
              value={formDesc}
              onChange={(e) => setFormDesc(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <AppwriteImageUploader
            value={formImage}
            onChange={setFormImage}
            folder="stamps"
            label="Badge Artwork (Appwrite: stamps/)"
          />

          <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={formPublished}
              onChange={(e) => setFormPublished(e.target.checked)}
              className="rounded border-slate-300"
            />
            Active / Published
          </label>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : editing ? "Save Changes" : "Create Badge"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
