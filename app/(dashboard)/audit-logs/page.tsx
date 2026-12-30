"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ClipboardList, RefreshCw, Search } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  LoadingBlock,
  PageHeader,
} from "@/components/ui/Primitives";
import { formatDateTime } from "@/lib/utils";

interface AuditLogRow {
  id: string;
  admin_uid: string;
  admin_email: string | null;
  action_type: string;
  target_type: string;
  target_id: string;
  reason: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

const ACTION_TYPES = [
  "user.disable",
  "user.enable",
  "user.grant_admin",
  "user.revoke_admin",
  "user.password_reset",
  "user.set_password",
  "user.moderate_profile",
  "place.create",
  "place.update",
  "place.publish",
  "place.unpublish",
  "place.delete",
  "event.create",
  "stamp.create",
  "stamp.update",
  "stamp.publish",
  "stamp.archive",
  "stamp.delete",
  "social_post.hide",
  "social_post.restore",
  "social_post.delete",
  "social_comment.hide",
  "social_comment.restore",
  "social_comment.delete",
  "itinerary.takedown",
  "itinerary.delete",
  "announcement.send",
];

export default function AuditLogsPage() {
  const [items, setItems] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [adminFilter, setAdminFilter] = useState("");
  const [actionType, setActionType] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ action_type: actionType });
      if (adminFilter.trim()) params.set("admin", adminFilter.trim());
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      const res = await fetch(`/api/admin/audit-logs?${params}`, {
        credentials: "include",
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load audit logs.");
      setItems(json.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, [adminFilter, actionType, from, to]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <div>
      <PageHeader
        title="Admin Audit Log"
        description="Immutable record of privileged administrative actions across Trippii."
        actions={
          <Button variant="secondary" onClick={loadLogs} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadLogs} />}

      <Card className="p-4 mb-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={adminFilter}
              onChange={(e) => setAdminFilter(e.target.value)}
              placeholder="Filter by admin email or UID..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <select
            value={actionType}
            onChange={(e) => setActionType(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="all">All Action Types</option>
            {ACTION_TYPES.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            aria-label="From date"
          />
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            aria-label="To date"
          />
        </div>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <LoadingBlock label="Loading audit entries..." />
        ) : items.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            <ClipboardList className="h-8 w-8 mx-auto text-slate-300 mb-2" />
            No audit log entries match your filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Admin</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Details / Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(log.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-medium text-slate-900">
                        {log.admin_email ?? log.admin_uid}
                      </p>
                      <p className="text-[11px] font-mono text-slate-400">{log.admin_uid}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          log.action_type.includes("delete") ||
                          log.action_type.includes("disable") ||
                          log.action_type.includes("hide")
                            ? "red"
                            : log.action_type.includes("create") ||
                                log.action_type.includes("publish") ||
                                log.action_type.includes("send")
                              ? "green"
                              : "slate"
                        }
                      >
                        {log.action_type}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-700">
                      {log.target_type}:{log.target_id}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 max-w-md">
                      {log.reason && <p className="font-medium text-slate-800">{log.reason}</p>}
                      {log.metadata && Object.keys(log.metadata).length > 0 && (
                        <p className="text-[11px] font-mono text-slate-400 truncate">
                          {JSON.stringify(log.metadata)}
                        </p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
