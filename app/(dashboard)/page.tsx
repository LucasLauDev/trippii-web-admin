"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  MapPin,
  CalendarDays,
  Award,
  MessageSquare,
  Route,
  Megaphone,
  RefreshCw,
  ArrowRight,
  Clock,
  ShieldCheck,
} from "lucide-react";
import { Badge, Button, Card, ErrorBanner, LoadingBlock, PageHeader } from "@/components/ui/Primitives";
import { formatDateTime } from "@/lib/utils";

interface OverviewResponse {
  generatedAt: string;
  kpis: {
    users: {
      totalRegistered: number;
      active: number;
      disabled: number;
      sampleProfiles: number;
    };
    places: {
      total: number;
      published: number;
      unpublished: number;
      byKind: {
        listing: number;
        city_landmark: number;
        regional_landmark: number;
      };
    };
    events: {
      total: number;
      ongoing: number;
      upcoming: number;
    };
    stamps: {
      total: number;
      published: number;
      totalEarned: number;
    };
    social: {
      postsTotal: number;
      postsVisible: number;
      postsHidden: number;
      commentsTotal: number;
      commentsVisible: number;
      commentsHidden: number;
    };
    itineraries: {
      publicCount: number;
    };
    announcements: {
      recentBatchesCount: number;
    };
  };
  recentAnnouncements: {
    batchId: string;
    title: string;
    body: string;
    sender: string;
    createdAt: string;
    recipientCount: number;
    readCount: number;
  }[];
  recentAuditLogs: {
    id: string;
    admin_email: string | null;
    action_type: string;
    target_type: string;
    target_id: string;
    reason: string | null;
    created_at: string;
  }[];
}

export default function OverviewPage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/overview", {
        credentials: "include",
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load dashboard overview.");
      setData(json as OverviewResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load overview.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOverview(false);
  }, [loadOverview]);

  return (
    <div>
      <PageHeader
        title="Overview Dashboard"
        description={
          data
            ? `Real-time Sarawak platform metrics • Last updated ${formatDateTime(data.generatedAt)}`
            : "Real-time KPIs across users, places, events, passport badges, social moderation, and announcements."
        }
        actions={
          <Button
            variant="secondary"
            onClick={() => loadOverview(true)}
            disabled={refreshing || loading}
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            Refresh KPIs
          </Button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => loadOverview(true)} />}

      {loading && !data ? (
        <LoadingBlock label="Fetching live metrics from Firebase Auth & Supabase..." />
      ) : data ? (
        <div className="space-y-6">
          {/* Primary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiCard
              href="/users"
              icon={Users}
              iconBg="bg-emerald-50 text-emerald-700"
              title="Registered Users"
              value={data.kpis.users.totalRegistered}
              sub={`${data.kpis.users.active} active • ${data.kpis.users.disabled} disabled`}
              badge={
                data.kpis.users.sampleProfiles > 0
                  ? `${data.kpis.users.sampleProfiles} sample`
                  : undefined
              }
            />
            <KpiCard
              href="/places"
              icon={MapPin}
              iconBg="bg-sky-50 text-sky-700"
              title="Sarawak Places"
              value={data.kpis.places.total}
              sub={`${data.kpis.places.published} published • ${data.kpis.places.unpublished} draft`}
            />
            <KpiCard
              href="/events"
              icon={CalendarDays}
              iconBg="bg-amber-50 text-amber-700"
              title="Events"
              value={data.kpis.events.total}
              sub={`${data.kpis.events.ongoing} ongoing • ${data.kpis.events.upcoming} upcoming`}
            />
            <KpiCard
              href="/badges"
              icon={Award}
              iconBg="bg-purple-50 text-purple-700"
              title="Passport Badges"
              value={data.kpis.stamps.total}
              sub={`${data.kpis.stamps.totalEarned} total stamps earned`}
            />
            <KpiCard
              href="/moderation"
              icon={MessageSquare}
              iconBg="bg-rose-50 text-rose-700"
              title="Social Posts & Comments"
              value={`${data.kpis.social.postsTotal} / ${data.kpis.social.commentsTotal}`}
              sub={`${data.kpis.social.postsHidden} hidden posts • ${data.kpis.social.commentsHidden} hidden comments`}
            />
            <KpiCard
              href="/itineraries"
              icon={Route}
              iconBg="bg-indigo-50 text-indigo-700"
              title="Public Itineraries"
              value={data.kpis.itineraries.publicCount}
              sub="Published traveller trip plans"
            />
            <KpiCard
              href="/announcements"
              icon={Megaphone}
              iconBg="bg-teal-50 text-teal-700"
              title="Announcements Sent"
              value={data.kpis.announcements.recentBatchesCount}
              sub="Push & in-app broadcast batches"
            />
            <KpiCard
              href="/catalogue"
              icon={ShieldCheck}
              iconBg="bg-slate-100 text-slate-700"
              title="Catalogue Health"
              value="Inspect"
              sub="Run integrity checks & export JSON/CSV"
            />
          </div>

          {/* Places Breakdown by Kind */}
          <Card className="p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Places by Kind</h2>
                <p className="text-xs text-slate-500">
                  Distribution across listings, city landmarks, and regional landmarks
                </p>
              </div>
              <Link
                href="/places"
                className="text-xs font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
              >
                Manage Places <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { label: "Listings", count: data.kpis.places.byKind.listing, color: "bg-emerald-600" },
                {
                  label: "City Landmarks",
                  count: data.kpis.places.byKind.city_landmark,
                  color: "bg-sky-600",
                },
                {
                  label: "Regional Landmarks",
                  count: data.kpis.places.byKind.regional_landmark,
                  color: "bg-amber-600",
                },
              ].map((item) => {
                const pct =
                  data.kpis.places.total > 0
                    ? Math.round((item.count / data.kpis.places.total) * 100)
                    : 0;
                return (
                  <div
                    key={item.label}
                    className="rounded-xl border border-slate-200 p-4 bg-slate-50/50"
                  >
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-700">{item.label}</span>
                      <span className="font-bold text-slate-900">{item.count}</span>
                    </div>
                    <div className="mt-2.5 h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div className={`h-full ${item.color}`} style={{ width: `${pct}%` }} />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1.5">{pct}% of catalogue</p>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Bottom Grid: Recent Announcements & Recent Audit Logs */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-slate-900">Recent Announcements</h2>
                <Link
                  href="/announcements"
                  className="text-xs font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
                >
                  Compose <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              {data.recentAnnouncements.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">
                  No announcements sent yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.recentAnnouncements.map((ann) => (
                    <div key={ann.batchId} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-slate-900">{ann.title}</p>
                        <Badge variant="blue">
                          {ann.readCount}/{ann.recipientCount} read
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2 mt-0.5">{ann.body}</p>
                      <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {formatDateTime(ann.createdAt)} &bull; {ann.sender}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-slate-900">Recent Admin Activity</h2>
                <Link
                  href="/audit-logs"
                  className="text-xs font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
                >
                  Full Log <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              {data.recentAuditLogs.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">
                  No admin actions recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.recentAuditLogs.map((log) => (
                    <div key={log.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant="slate">{log.action_type}</Badge>
                          <span className="text-xs font-mono text-slate-600 truncate">
                            {log.target_type}:{log.target_id}
                          </span>
                        </div>
                        {log.reason && (
                          <p className="text-xs text-slate-500 mt-1 truncate">{log.reason}</p>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                        {formatDateTime(log.created_at)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function KpiCard({
  href,
  icon: Icon,
  iconBg,
  title,
  value,
  sub,
  badge,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  title: string;
  value: number | string;
  sub: string;
  badge?: string;
}) {
  return (
    <Link
      href={href}
      className="group bg-white rounded-xl border border-slate-200 p-5 shadow-xs hover:border-emerald-400 hover:shadow-sm transition flex flex-col justify-between"
    >
      <div className="flex items-start justify-between gap-3">
        <div className={`h-10 w-10 rounded-xl flex items-center justify-center ${iconBg}`}>
          <Icon className="h-5 w-5" />
        </div>
        {badge ? (
          <Badge variant="amber">{badge}</Badge>
        ) : (
          <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition" />
        )}
      </div>
      <div className="mt-4">
        <p className="text-xs font-medium text-slate-500">{title}</p>
        <p className="text-2xl font-bold text-slate-900 mt-0.5 tracking-tight">{value}</p>
        <p className="text-xs text-slate-500 mt-1">{sub}</p>
      </div>
    </Link>
  );
}
