"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { MapPin, CalendarDays, Award, Plus, RefreshCw, ArrowRight } from "lucide-react";
import { Badge, Button, Card, ErrorBanner, LoadingBlock, PageHeader } from "@/components/ui/Primitives";

interface TownStat {
  id: string;
  name: string;
  divisionId: string;
  lat: number;
  lng: number;
  placesCount: number;
  publishedPlacesCount: number;
  eventsCount: number;
  stampsCount: number;
}

interface DivisionGroup {
  id: string;
  name: string;
  towns: TownStat[];
  totalPlaces: number;
  totalEvents: number;
  totalStamps: number;
}

export default function TownsPage() {
  const [divisions, setDivisions] = useState<DivisionGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTowns = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/towns", {
        credentials: "include",
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load Sarawak towns.");
      setDivisions(json.divisions);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load towns.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTowns();
  }, [loadTowns]);

  return (
    <div>
      <PageHeader
        title="Sarawak Towns Taxonomy"
        description="Read-only catalogue of 22 Sarawak towns grouped across 12 administrative divisions."
        actions={
          <Button variant="secondary" onClick={loadTowns} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh Counts
          </Button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadTowns} />}

      {loading ? (
        <LoadingBlock label="Loading 22 Sarawak towns across 12 divisions..." />
      ) : (
        <div className="space-y-6">
          {divisions.map((div) => (
            <Card key={div.id} className="overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    {div.name} Division{" "}
                    <span className="text-xs font-normal text-slate-500">
                      ({div.towns.length} {div.towns.length === 1 ? "town" : "towns"})
                    </span>
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="blue">{div.totalPlaces} places</Badge>
                  <Badge variant="amber">{div.totalEvents} events</Badge>
                  <Badge variant="purple">{div.totalStamps} badges</Badge>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 p-4">
                {div.towns.map((town) => (
                  <div
                    key={town.id}
                    className="rounded-xl border border-slate-200 p-4 hover:border-emerald-400 transition flex flex-col justify-between bg-white"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-semibold text-slate-900">{town.name}</h3>
                          <p className="text-[11px] font-mono text-slate-400">{town.id}</p>
                        </div>
                        <span className="text-[11px] font-mono text-slate-400">
                          {town.lat.toFixed(2)}, {town.lng.toFixed(2)}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 mt-3.5">
                        <div className="rounded-lg bg-slate-50 border border-slate-100 p-2 text-center">
                          <MapPin className="h-3.5 w-3.5 text-sky-600 mx-auto mb-0.5" />
                          <p className="text-sm font-bold text-slate-900">{town.placesCount}</p>
                          <p className="text-[10px] text-slate-500">Places</p>
                        </div>
                        <div className="rounded-lg bg-slate-50 border border-slate-100 p-2 text-center">
                          <CalendarDays className="h-3.5 w-3.5 text-amber-600 mx-auto mb-0.5" />
                          <p className="text-sm font-bold text-slate-900">{town.eventsCount}</p>
                          <p className="text-[10px] text-slate-500">Events</p>
                        </div>
                        <div className="rounded-lg bg-slate-50 border border-slate-100 p-2 text-center">
                          <Award className="h-3.5 w-3.5 text-purple-600 mx-auto mb-0.5" />
                          <p className="text-sm font-bold text-slate-900">{town.stampsCount}</p>
                          <p className="text-[10px] text-slate-500">Badges</p>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-slate-100">
                      <Link
                        href={`/places?town=${encodeURIComponent(town.id)}`}
                        className="text-xs font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
                      >
                        Manage places <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                      <Link
                        href={`/places?town=${encodeURIComponent(town.id)}&create=1`}
                        className="text-xs font-medium px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 hover:bg-emerald-100 inline-flex items-center gap-1"
                      >
                        <Plus className="h-3 w-3" /> Add Place
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
