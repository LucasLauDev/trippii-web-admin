"use client";

import React, { useState } from "react";
import { Leaf, Utensils, Waves, BedDouble, Landmark, CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";

const CATEGORY_ICONS = {
  nature: Leaf,
  food: Utensils,
  coast: Waves,
  stays: BedDouble,
  culture: Landmark,
  events: CalendarDays,
} as const;

/**
 * Mobile fallback chain: image_url -> bundled asset (public/<asset_path without "assets/">)
 * -> category placeholder.
 */
export function PlaceImage({
  imageUrl,
  assetPath,
  category,
  alt,
  className,
}: {
  imageUrl?: string | null;
  assetPath?: string | null;
  category?: string;
  alt: string;
  className?: string;
}) {
  const bundled = assetPath ? `/${assetPath.replace(/^assets\//, "")}` : null;
  const sources = [imageUrl, bundled].filter((s): s is string => Boolean(s && s.trim()));
  const [index, setIndex] = useState(0);

  if (index < sources.length) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={sources[index]}
        alt={alt}
        loading="lazy"
        className={cn("object-cover bg-slate-100", className)}
        onError={() => setIndex((i) => i + 1)}
      />
    );
  }

  const Icon = CATEGORY_ICONS[(category as keyof typeof CATEGORY_ICONS) ?? "nature"] ?? Leaf;
  return (
    <div
      className={cn(
        "flex items-center justify-center bg-gradient-to-br from-emerald-50 to-sky-100 text-emerald-700",
        className
      )}
      aria-label={alt}
    >
      <Icon className="h-1/2 w-1/2 max-h-8 max-w-8 opacity-70" />
    </div>
  );
}
