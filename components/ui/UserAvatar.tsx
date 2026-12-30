"use client";

import React, { useState } from "react";
import { AVATAR_PRESETS } from "@/lib/constants/sarawak";
import { cn } from "@/lib/utils";

const SPECIAL_SEEDS: Record<string, string> = {
  iman: "hornbill",
  lucas: "bear",
  nadia: "cat",
  "": "bird",
};

/** Mirrors lib/ui/core/widgets/user_avatar.dart seed resolution. */
export function resolvePresetFromSeed(seed: string) {
  const trimmed = (seed ?? "").trim();
  const special = SPECIAL_SEEDS[trimmed];
  if (special !== undefined) {
    return AVATAR_PRESETS.find((p) => p.id === special)!;
  }
  let hash = 0;
  for (let i = 0; i < trimmed.length; i++) {
    hash = (hash * 31 + trimmed.charCodeAt(i)) & 0x7fffffff;
  }
  const order = ["hornbill", "bear", "cat", "bird"];
  return AVATAR_PRESETS.find((p) => p.id === order[hash % 4])!;
}

export function UserAvatar({
  avatarUrl,
  seed,
  name,
  size = 36,
  className,
}: {
  avatarUrl?: string | null;
  seed?: string | null;
  name?: string;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const url = (avatarUrl ?? "").trim();
  const style = { width: size, height: size };

  if (url.startsWith("preset:")) {
    const preset = AVATAR_PRESETS.find((p) => p.token === url);
    if (preset) return <PresetCircle preset={preset} style={style} className={className} name={name} />;
  }

  const fallback = resolvePresetFromSeed(seed ?? "");

  if (!failed && /^https?:\/\//i.test(url)) {
    return (
      <span
        className={cn("inline-block rounded-full overflow-hidden shrink-0 border border-slate-200", className)}
        style={{ ...style, backgroundColor: fallback.bgHex }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={name ?? "avatar"}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      </span>
    );
  }

  return <PresetCircle preset={fallback} style={style} className={className} name={name} />;
}

function PresetCircle({
  preset,
  style,
  className,
  name,
}: {
  preset: (typeof AVATAR_PRESETS)[number];
  style: React.CSSProperties;
  className?: string;
  name?: string;
}) {
  return (
    <span
      className={cn("inline-flex items-center justify-center rounded-full shrink-0 border border-black/5", className)}
      style={{ ...style, backgroundColor: preset.bgHex }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={preset.src} alt={name ?? preset.label} className="h-[78%] w-[78%]" />
    </span>
  );
}
