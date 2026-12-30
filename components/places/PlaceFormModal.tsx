"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  ALL_KNOWN_TOWN_MAP,
  PLACE_CATEGORIES,
  PLACE_KINDS,
  REGIONAL_LANDMARK_KINDS,
  SARAWAK_TOWNS,
  TOWN_MAP,
  isWithinSarawakBounds,
  slugify,
} from "@/lib/constants/sarawak";
import { Button, ErrorBanner, Modal } from "@/components/ui/Primitives";
import { AppwriteImageUploader } from "@/components/media/AppwriteImageUploader";

const SarawakMapPicker = dynamic(() => import("@/components/maps/SarawakMapPicker"), {
  ssr: false,
  loading: () => (
    <div className="h-56 w-full rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center text-xs text-slate-500">
      Loading Sarawak map...
    </div>
  ),
});

export interface PlaceRecord {
  id: string;
  asset_path?: string | null;
  name: string;
  label: string | null;
  place_kind: "listing" | "city_landmark" | "regional_landmark";
  landmark_kind: string | null;
  category: "nature" | "food" | "coast" | "stays" | "culture" | "events";
  type_label: string | null;
  town_id: string;
  division_id: string | null;
  locality: string | null;
  location: string;
  latitude: number;
  longitude: number;
  description: string;
  image_url: string | null;
  opening_hours: string;
  access_info: string | null;
  event_start: string | null;
  event_end: string | null;
  google_maps_cid: string | null;
  rating: number | null;
  review_count: number | null;
  source_url: string | null;
  is_discover_featured: boolean;
  is_published: boolean;
}

function toDatetimeLocal(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function PlaceFormModal({
  open,
  onClose,
  onSaved,
  editing,
  defaultTownId,
  eventMode = false,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  editing: PlaceRecord | null;
  defaultTownId?: string;
  eventMode?: boolean;
}) {
  const isEdit = Boolean(editing);

  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [placeKind, setPlaceKind] = useState<PlaceRecord["place_kind"]>("listing");
  const [category, setCategory] = useState<PlaceRecord["category"]>(
    eventMode ? "events" : "nature"
  );
  const [townId, setTownId] = useState(defaultTownId || "kuching");
  const [location, setLocation] = useState("");
  const [latitude, setLatitude] = useState(1.5533);
  const [longitude, setLongitude] = useState(110.3592);
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");

  // Optional metadata
  const [label, setLabel] = useState("");
  const [landmarkKind, setLandmarkKind] = useState("");
  const [typeLabel, setTypeLabel] = useState("");
  const [locality, setLocality] = useState("");
  const [openingHours, setOpeningHours] = useState(
    "Open daily · Check locally before visiting"
  );
  const [accessInfo, setAccessInfo] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [googleMapsCid, setGoogleMapsCid] = useState("");
  const [rating, setRating] = useState("");
  const [reviewCount, setReviewCount] = useState("");
  const [isFeatured, setIsFeatured] = useState(false);
  const [isPublished, setIsPublished] = useState(true);
  const [eventStart, setEventStart] = useState("");
  const [eventEnd, setEventEnd] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      setId(editing.id);
      setName(editing.name);
      setPlaceKind(editing.place_kind);
      setCategory(editing.category);
      setTownId(editing.town_id);
      setLocation(editing.location);
      setLatitude(editing.latitude);
      setLongitude(editing.longitude);
      setDescription(editing.description);
      setImageUrl(editing.image_url ?? "");
      setLabel(editing.label ?? "");
      setLandmarkKind(editing.landmark_kind ?? "");
      setTypeLabel(editing.type_label ?? "");
      setLocality(editing.locality ?? "");
      setOpeningHours(editing.opening_hours ?? "");
      setAccessInfo(editing.access_info ?? "");
      setSourceUrl(editing.source_url ?? "");
      setGoogleMapsCid(editing.google_maps_cid ?? "");
      setRating(editing.rating !== null && editing.rating !== undefined ? String(editing.rating) : "");
      setReviewCount(
        editing.review_count !== null && editing.review_count !== undefined
          ? String(editing.review_count)
          : ""
      );
      setIsFeatured(Boolean(editing.is_discover_featured));
      setIsPublished(editing.is_published !== false);
      setEventStart(toDatetimeLocal(editing.event_start));
      setEventEnd(toDatetimeLocal(editing.event_end));
    } else {
      const town = TOWN_MAP.get(defaultTownId || "kuching") ?? SARAWAK_TOWNS[0]!;
      setId("");
      setName("");
      setPlaceKind("listing");
      setCategory(eventMode ? "events" : "nature");
      setTownId(town.id);
      setLocation(`${town.name}, Sarawak`);
      setLatitude(town.lat);
      setLongitude(town.lng);
      setDescription("");
      setImageUrl("");
      setLabel("");
      setLandmarkKind("");
      setTypeLabel("");
      setLocality("");
      setOpeningHours("Open daily · Check locally before visiting");
      setAccessInfo("");
      setSourceUrl("");
      setGoogleMapsCid("");
      setRating("");
      setReviewCount("");
      setIsFeatured(false);
      setIsPublished(true);
      setEventStart("");
      setEventEnd("");
    }
  }, [open, editing, defaultTownId, eventMode]);

  const selectedTown = ALL_KNOWN_TOWN_MAP.get(townId);

  function handleTownChange(nextTownId: string) {
    setTownId(nextTownId);
    const town = TOWN_MAP.get(nextTownId);
    if (town && !isEdit) {
      setLatitude(town.lat);
      setLongitude(town.lng);
      if (!location || location.endsWith(", Sarawak")) {
        setLocation(`${town.name}, Sarawak`);
      }
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!isWithinSarawakBounds(latitude, longitude)) {
      setError("Coordinates must be within valid Sarawak geographic bounds.");
      return;
    }

    if (category === "events" && eventStart && eventEnd) {
      if (new Date(eventEnd).getTime() < new Date(eventStart).getTime()) {
        setError("Event end time must be on or after event start time.");
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        ...(isEdit ? {} : { id: id.trim() }),
        name: name.trim(),
        place_kind: placeKind,
        category,
        town_id: townId,
        location: location.trim(),
        latitude: Number(latitude),
        longitude: Number(longitude),
        description: description.trim(),
        image_url: imageUrl.trim() || null,
        label: label.trim() || null,
        landmark_kind: landmarkKind.trim() || null,
        type_label: typeLabel.trim() || null,
        locality: locality.trim() || null,
        opening_hours: openingHours.trim() || "Open daily · Check locally before visiting",
        access_info: accessInfo.trim() || null,
        source_url: sourceUrl.trim() || null,
        google_maps_cid: googleMapsCid.trim() || null,
        rating: rating.trim() ? Number(rating) : null,
        review_count: reviewCount.trim() ? Number(reviewCount) : null,
        is_discover_featured: isFeatured,
        is_published: isPublished,
        event_start: eventStart ? new Date(eventStart).toISOString() : null,
        event_end: eventEnd ? new Date(eventEnd).toISOString() : null,
      };

      const url = isEdit
        ? `/api/admin/places/${encodeURIComponent(editing!.id)}`
        : "/api/admin/places";
      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save place.");
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        isEdit
          ? `Edit ${eventMode ? "Event" : "Place"}: ${editing!.name}`
          : `Create New ${eventMode ? "Event" : "Place"}`
      }
      subtitle={
        isEdit
          ? `Immutable ID: ${editing!.id}`
          : "All coordinates are validated against Sarawak geographic bounds."
      }
      maxWidth="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && <ErrorBanner message={error} />}

        {/* Core Required Fields */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Name *
            </label>
            <input
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!isEdit && !id) {
                  setId(slugify(e.target.value));
                }
              }}
              placeholder="e.g. Bako National Park"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Stable Slug ID * {isEdit && "(Immutable)"}
            </label>
            <input
              required
              disabled={isEdit}
              value={id}
              onChange={(e) => setId(slugify(e.target.value))}
              placeholder="e.g. bako-national-park"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono disabled:bg-slate-100 disabled:text-slate-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Place Kind *
            </label>
            <select
              value={placeKind}
              onChange={(e) => setPlaceKind(e.target.value as PlaceRecord["place_kind"])}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              {PLACE_KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Category *
            </label>
            <select
              value={category}
              disabled={eventMode}
              onChange={(e) => setCategory(e.target.value as PlaceRecord["category"])}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white disabled:bg-slate-100"
            >
              {PLACE_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Sarawak Town * (Division: {selectedTown?.divisionId ?? "—"})
            </label>
            <select
              value={townId}
              onChange={(e) => handleTownChange(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              {!TOWN_MAP.has(townId) && ALL_KNOWN_TOWN_MAP.has(townId) && (
                <option value={townId}>{ALL_KNOWN_TOWN_MAP.get(townId)!.name} (legacy locality)</option>
              )}
              {SARAWAK_TOWNS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.divisionId})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Location / Venue Address *
            </label>
            <input
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Jalan Bako, Kuching, Sarawak"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
        </div>

        {/* Event Timestamps */}
        {(category === "events" || eventMode) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-3.5 rounded-xl bg-amber-50/70 border border-amber-200">
            <div>
              <label className="block text-xs font-medium text-amber-900 mb-1">
                Event Start *
              </label>
              <input
                type="datetime-local"
                required={category === "events"}
                value={eventStart}
                onChange={(e) => setEventStart(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-amber-300 text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-amber-900 mb-1">
                Event End *
              </label>
              <input
                type="datetime-local"
                required={category === "events"}
                value={eventEnd}
                onChange={(e) => setEventEnd(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-amber-300 text-sm bg-white"
              />
            </div>
          </div>
        )}

        {/* Coordinates + Sarawak Map Picker */}
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Latitude *
              </label>
              <input
                type="number"
                step="any"
                required
                value={latitude}
                onChange={(e) => setLatitude(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Longitude *
              </label>
              <input
                type="number"
                step="any"
                required
                value={longitude}
                onChange={(e) => setLongitude(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </div>
          </div>
          <SarawakMapPicker
            latitude={latitude}
            longitude={longitude}
            onChange={(lat, lng) => {
              setLatitude(lat);
              setLongitude(lng);
            }}
          />
        </div>

        {/* Description */}
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Description *
          </label>
          <textarea
            required
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what makes this Sarawak location special..."
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>

        {/* Appwrite Image Uploader */}
        <AppwriteImageUploader
          value={imageUrl}
          onChange={setImageUrl}
          folder="places"
          allowFolderToggle
          label="Place Image (Appwrite Storage)"
        />

        {/* Optional Metadata */}
        <details className="rounded-xl border border-slate-200 p-4 bg-slate-50/50">
          <summary className="text-xs font-semibold text-slate-700 cursor-pointer">
            Optional Metadata (labels, hours, access info, source URL, Google Maps CID, ratings)
          </summary>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
            <div>
              <label className="block text-xs text-slate-600 mb-1">Label</label>
              <input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Type Label</label>
              <input
                value={typeLabel}
                onChange={(e) => setTypeLabel(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">
                Landmark Kind {placeKind === "regional_landmark" ? "(regional symbol)" : ""}
              </label>
              {placeKind === "regional_landmark" ? (
                <select
                  value={landmarkKind}
                  onChange={(e) => setLandmarkKind(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  <option value="">Select...</option>
                  {REGIONAL_LANDMARK_KINDS.map((k) => (
                    <option key={k.value} value={k.camel}>
                      {k.label} ({k.value})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  value={landmarkKind}
                  onChange={(e) => setLandmarkKind(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
                />
              )}
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Locality</label>
              <input
                value={locality}
                onChange={(e) => setLocality(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-600 mb-1">Opening Hours</label>
              <input
                value={openingHours}
                onChange={(e) => setOpeningHours(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-600 mb-1">Access Info</label>
              <input
                value={accessInfo}
                onChange={(e) => setAccessInfo(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Source URL</label>
              <input
                type="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Google Maps CID</label>
              <input
                value={googleMapsCid}
                onChange={(e) => setGoogleMapsCid(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Rating (0–5)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="5"
                value={rating}
                onChange={(e) => setRating(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Review Count</label>
              <input
                type="number"
                min="0"
                value={reviewCount}
                onChange={(e) => setReviewCount(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
              />
            </div>
          </div>
        </details>

        {/* Toggles */}
        <div className="flex flex-wrap items-center gap-6 pt-1">
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
              className="rounded border-slate-300 text-emerald-700"
            />
            Published (visible in mobile discovery)
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
              className="rounded border-slate-300 text-emerald-700"
            />
            Discover Featured
          </label>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-slate-200 sticky bottom-0 bg-white">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : isEdit ? "Save Changes" : `Create ${eventMode ? "Event" : "Place"}`}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
