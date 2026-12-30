"use client";

import React, { useRef, useState } from "react";
import { Upload, Loader2, Trash2, Image as ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/Primitives";

export function AppwriteImageUploader({
  value,
  onChange,
  folder = "places",
  allowFolderToggle = false,
  label = "Cover Image",
}: {
  value: string;
  onChange: (url: string) => void;
  folder?: "places" | "places/illustrations" | "stamps" | "profiles";
  allowFolderToggle?: boolean;
  label?: string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFolder, setSelectedFolder] = useState(folder);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);

    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", selectedFolder);
      if (value) fd.append("previousUrl", value);

      const res = await fetch("/api/admin/upload", {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Upload failed.");
      onChange(json.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-medium text-slate-700">{label}</label>
        {allowFolderToggle && (
          <select
            value={selectedFolder}
            onChange={(e) =>
              setSelectedFolder(e.target.value as "places" | "places/illustrations")
            }
            className="text-xs px-2 py-1 rounded border border-slate-300 bg-white"
          >
            <option value="places">Appwrite: places/</option>
            <option value="places/illustrations">Appwrite: places/illustrations/</option>
          </select>
        )}
      </div>

      <div className="flex items-start gap-3">
        <div className="h-20 w-28 rounded-lg border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center shrink-0">
          {value ? (
            <img src={value} alt="Preview" className="h-full w-full object-cover" />
          ) : (
            <ImageIcon className="h-6 w-6 text-slate-300" />
          )}
        </div>

        <div className="flex-1 space-y-2">
          <input
            type="url"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="https://... or upload directly to Appwrite Storage"
            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
          />
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
            >
              {uploading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Uploading...
                </>
              ) : (
                <>
                  <Upload className="h-3.5 w-3.5" /> {value ? "Replace Image" : "Upload Image"}
                </>
              )}
            </Button>
            {value && (
              <Button type="button" size="sm" variant="ghost" onClick={() => onChange("")}>
                <Trash2 className="h-3.5 w-3.5 text-rose-600" /> Clear
              </Button>
            )}
          </div>
          {error && <p className="text-xs text-rose-600">{error}</p>}
        </div>
      </div>
    </div>
  );
}
