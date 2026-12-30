"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Plus,
  Search,
  RefreshCw,
  Edit3,
  Eye,
  EyeOff,
  Trash2,
  Star,
} from "lucide-react";
import {
  ALL_KNOWN_TOWN_MAP,
  PLACE_CATEGORIES,
  PLACE_KINDS,
  SARAWAK_DIVISIONS,
  SARAWAK_TOWNS,
} from "@/lib/constants/sarawak";
import { PlaceImage } from "@/components/places/PlaceImage";
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  LoadingBlock,
  PageHeader,
} from "@/components/ui/Primitives";
import { PlaceFormModal, type PlaceRecord } from "@/components/places/PlaceFormModal";

function PlacesContent() {
  const searchParams = useSearchParams();
  const initialTown = searchParams.get("town") || "all";
  const initialCreate = searchParams.get("create") === "1";

  const [items, setItems] = useState<PlaceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState("");
  const [placeKind, setPlaceKind] = useState("all");
  const [category, setCategory] = useState("all");
  const [townId, setTownId] = useState(initialTown);
  const [divisionId, setDivisionId] = useState("all");
  const [publishStatus, setPublishStatus] = useState("all");
  const [featured, setFeatured] = useState("all");

  const [modalOpen, setModalOpen] = useState(initialCreate);
  const [editing, setEditing] = useState<PlaceRecord | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadPlaces = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        place_kind: placeKind,
        category,
        town_id: townId,
        division_id: divisionId,
        publish_status: publishStatus,
        featured,
      });
      if (q.trim()) params.set("q", q.trim());
      const res = await fetch(`/api/admin/places?${params}`, {
        credentials: "include",
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load places.");
      setItems(json.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load places.");
    } finally {
      setLoading(false);
    }
  }, [q, placeKind, category, townId, divisionId, publishStatus, featured]);

  useEffect(() => {
    loadPlaces();
  }, [loadPlaces]);

  async function togglePublish(place: PlaceRecord) {
    setBusyId(place.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/places/${encodeURIComponent(place.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ is_published: !place.is_published }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update publish status.");
      await loadPlaces();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(place: PlaceRecord) {
    if (!confirm(`Permanently delete "${place.name}" (${place.id})?`)) return;
    setBusyId(place.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/places/${encodeURIComponent(place.id)}`, {
        method: "DELETE",
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Delete failed.");
      await loadPlaces();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Places Management"
        description={`Manage all Sarawak destinations (${items.length} matching records).`}
        actions={
          <>
            <Button variant="secondary" onClick={loadPlaces} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" /> Add Place
            </Button>
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadPlaces} />}

      {/* Filters */}
      <Card className="p-4 mb-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="sm:col-span-2 relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name, ID, location, locality..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <select
            value={townId}
            onChange={(e) => setTownId(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="all">All 22 Towns</option>
            {SARAWAK_TOWNS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <select
            value={divisionId}
            onChange={(e) => setDivisionId(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="all">All 12 Divisions</option>
            {SARAWAK_DIVISIONS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            value={placeKind}
            onChange={(e) => setPlaceKind(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="all">All Place Kinds</option>
            {PLACE_KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="all">All Categories</option>
            {PLACE_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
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
            <option value="unpublished">Unpublished / Draft</option>
          </select>
          <select
            value={featured}
            onChange={(e) => setFeatured(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="all">Featured &amp; Standard</option>
            <option value="featured">Discover Featured Only</option>
            <option value="standard">Non-Featured Only</option>
          </select>
        </div>
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <LoadingBlock label="Loading places..." />
        ) : items.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-500">No places match your filters.</p>
        ) : (
          <>
          <div className="md:hidden divide-y divide-slate-100">
            {items.map((p) => (
              <div key={p.id} className="p-3.5 flex gap-3">
                <PlaceImage
                  imageUrl={p.image_url}
                  assetPath={p.asset_path}
                  category={p.category}
                  alt={p.name}
                  className="h-16 w-20 rounded-lg border border-slate-200 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-900 truncate">{p.name}</p>
                  <p className="text-xs text-slate-500 truncate">
                    {ALL_KNOWN_TOWN_MAP.get(p.town_id)?.name ?? p.town_id} • {p.category}
                  </p>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {p.is_published !== false ? <Badge variant="green">Published</Badge> : <Badge variant="amber">Draft</Badge>}
                    {p.is_discover_featured && <Badge variant="amber">Featured</Badge>}
                  </div>
                  <div className="flex gap-1.5 mt-2">
                    <Button size="sm" variant="secondary" onClick={() => { setEditing(p); setModalOpen(true); }}>
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button size="sm" variant="ghost" disabled={busyId === p.id} onClick={() => togglePublish(p)}>
                      {p.is_published !== false ? <EyeOff className="h-3.5 w-3.5 text-amber-700" /> : <Eye className="h-3.5 w-3.5 text-emerald-700" />}
                    </Button>
                    <Button size="sm" variant="ghost" disabled={busyId === p.id} onClick={() => handleDelete(p)}>
                      <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Place</th>
                  <th className="px-4 py-3">Town / Division</th>
                  <th className="px-4 py-3">Kind / Category</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((p) => {
                  const town = ALL_KNOWN_TOWN_MAP.get(p.town_id);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <PlaceImage
                            imageUrl={p.image_url}
                            assetPath={p.asset_path}
                            category={p.category}
                            alt={p.name}
                            className="h-11 w-14 rounded-lg border border-slate-200 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 flex items-center gap-1.5">
                              <span className="truncate">{p.name}</span>
                              {p.is_discover_featured && (
                                <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-400 shrink-0" />
                              )}
                            </p>
                            <p className="text-xs font-mono text-slate-400 truncate">{p.id}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-slate-800 font-medium">{town?.name ?? p.town_id}</p>
                        <p className="text-xs text-slate-500 capitalize">
                          {p.division_id ?? town?.divisionId ?? "—"}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          <Badge variant="blue">{p.category}</Badge>
                          <Badge variant="slate">{p.place_kind.replace("_", " ")}</Badge>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {p.is_published !== false ? (
                          <Badge variant="green">Published</Badge>
                        ) : (
                          <Badge variant="amber">Draft</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setEditing(p);
                              setModalOpen(true);
                            }}
                          >
                            <Edit3 className="h-3.5 w-3.5" /> Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busyId === p.id}
                            onClick={() => togglePublish(p)}
                            title={p.is_published !== false ? "Unpublish" : "Publish"}
                          >
                            {p.is_published !== false ? (
                              <EyeOff className="h-3.5 w-3.5 text-amber-700" />
                            ) : (
                              <Eye className="h-3.5 w-3.5 text-emerald-700" />
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busyId === p.id}
                            onClick={() => handleDelete(p)}
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Card>

      <PlaceFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={loadPlaces}
        editing={editing}
        defaultTownId={townId !== "all" ? townId : undefined}
      />
    </div>
  );
}

export default function PlacesPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading places..." />}>
      <PlacesContent />
    </Suspense>
  );
}
