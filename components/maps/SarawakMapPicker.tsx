"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import { SARAWAK_BOUNDS, isWithinSarawakBounds } from "@/lib/constants/sarawak";

export default function SarawakMapPicker({
  latitude,
  longitude,
  onChange,
}: {
  latitude: number;
  longitude: number;
  onChange: (lat: number, lng: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const inBounds = isWithinSarawakBounds(latitude, longitude);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const bounds = L.latLngBounds(
      [SARAWAK_BOUNDS.minLat, SARAWAK_BOUNDS.minLng],
      [SARAWAK_BOUNDS.maxLat, SARAWAK_BOUNDS.maxLng]
    );

    const startLat = inBounds ? latitude : SARAWAK_BOUNDS.centerLat;
    const startLng = inBounds ? longitude : SARAWAK_BOUNDS.centerLng;

    const map = L.map(containerRef.current, {
      center: [startLat, startLng],
      zoom: inBounds ? 11 : 7,
      minZoom: 6,
      maxZoom: 18,
      maxBounds: bounds.pad(0.15),
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(map);

    // Draw Sarawak valid bounds box
    L.rectangle(bounds, {
      color: "#047857",
      weight: 1.5,
      dashArray: "6 4",
      fillOpacity: 0.03,
    }).addTo(map);

    const marker = L.circleMarker([startLat, startLng], {
      radius: 9,
      color: "#065f46",
      weight: 2.5,
      fillColor: "#10b981",
      fillOpacity: 0.85,
    }).addTo(map);

    map.on("click", (ev: L.LeafletMouseEvent) => {
      const nextLat = Number(ev.latlng.lat.toFixed(6));
      const nextLng = Number(ev.latlng.lng.toFixed(6));
      marker.setLatLng([nextLat, nextLng]);
      onChangeRef.current(nextLat, nextLng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mapRef.current || !markerRef.current) return;
    if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
      markerRef.current.setLatLng([latitude, longitude]);
      mapRef.current.panTo([latitude, longitude], { animate: true });
    }
  }, [latitude, longitude]);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-700">
          Interactive Sarawak Map (click to set coordinates)
        </span>
        <span
          className={
            inBounds ? "text-emerald-700 font-medium" : "text-rose-600 font-semibold"
          }
        >
          {inBounds
            ? `Valid Sarawak coordinates (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`
            : "Outside Sarawak bounds!"}
        </span>
      </div>
      <div
        ref={containerRef}
        className="h-56 w-full rounded-xl border border-slate-300 overflow-hidden"
      />
    </div>
  );
}
