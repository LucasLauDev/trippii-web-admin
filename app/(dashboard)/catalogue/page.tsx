"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  AlertTriangle,
  XCircle,
  Download,
  RefreshCw,
  ExternalLink,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  LoadingBlock,
  PageHeader,
} from "@/components/ui/Primitives";
import { formatDateTime } from "@/lib/utils";

interface HealthIssue {
  id: string;
  severity: "error" | "warning";
  entityType: "place" | "stamp";
  entityId: string;
  entityName: string;
  code: string;
  message: string;
}

interface HealthReport {
  checkedAt: string;
  scannedPlaces: number;
  scannedStamps: number;
  errorCount: number;
  warningCount: number;
  issues: HealthIssue[];
}

export default function CataloguePage() {
  const [report, setReport] = useState<HealthReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [severityFilter, setSeverityFilter] = useState<"all" | "error" | "warning">("all");

  const runCheck = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/catalogue/health", {
        credentials: "include",
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Health check failed.");
      setReport(json as HealthReport);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Health check failed.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    runCheck();
  }, [runCheck]);

  const filteredIssues = (report?.issues ?? []).filter((i) =>
    severityFilter === "all" ? true : i.severity === severityFilter
  );

  return (
    <div>
      <PageHeader
        title="Catalogue Health & Export"
        description="Automated integrity checks across Sarawak places & passport badges, plus JSON/CSV exports."
        actions={
          <Button variant="secondary" onClick={runCheck} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Run Health Check
          </Button>
        }
      />

      {/* Export Controls */}
      <Card className="p-5 mb-6">
        <h2 className="text-sm font-semibold text-slate-900 mb-1">
          Export Published Catalogue
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          Download published records for backups or offline mobile app bundle preparation.
        </p>
        <div className="flex flex-wrap gap-2.5">
          <a href="/api/admin/catalogue/export?target=all&format=json">
            <Button size="sm">
              <Download className="h-3.5 w-3.5" /> Full Catalogue (JSON)
            </Button>
          </a>
          <a href="/api/admin/catalogue/export?target=places&format=json">
            <Button size="sm" variant="secondary">
              <Download className="h-3.5 w-3.5" /> Places (JSON)
            </Button>
          </a>
          <a href="/api/admin/catalogue/export?target=places&format=csv">
            <Button size="sm" variant="secondary">
              <Download className="h-3.5 w-3.5" /> Places (CSV)
            </Button>
          </a>
          <a href="/api/admin/catalogue/export?target=stamps&format=json">
            <Button size="sm" variant="secondary">
              <Download className="h-3.5 w-3.5" /> Passport Badges (JSON)
            </Button>
          </a>
          <a href="/api/admin/catalogue/export?target=stamps&format=csv">
            <Button size="sm" variant="secondary">
              <Download className="h-3.5 w-3.5" /> Passport Badges (CSV)
            </Button>
          </a>
        </div>
      </Card>

      {error && <ErrorBanner message={error} onRetry={runCheck} />}

      {loading ? (
        <LoadingBlock label="Scanning places and stamps for integrity issues..." />
      ) : report ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Card className="p-4">
              <p className="text-xs text-slate-500">Places Scanned</p>
              <p className="text-2xl font-bold text-slate-900 mt-0.5">{report.scannedPlaces}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-slate-500">Badges Scanned</p>
              <p className="text-2xl font-bold text-slate-900 mt-0.5">{report.scannedStamps}</p>
            </Card>
            <Card className="p-4 border-rose-200 bg-rose-50/40">
              <p className="text-xs text-rose-700">Errors</p>
              <p className="text-2xl font-bold text-rose-900 mt-0.5">{report.errorCount}</p>
            </Card>
            <Card className="p-4 border-amber-200 bg-amber-50/40">
              <p className="text-xs text-amber-700">Warnings</p>
              <p className="text-2xl font-bold text-amber-900 mt-0.5">{report.warningCount}</p>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Health Check Findings ({filteredIssues.length})
                </h2>
                <p className="text-[11px] text-slate-500">
                  Checked at {formatDateTime(report.checkedAt)}
                </p>
              </div>
              <div className="flex gap-1.5">
                {(["all", "error", "warning"] as const).map((sev) => (
                  <Button
                    key={sev}
                    size="sm"
                    variant={severityFilter === sev ? "primary" : "secondary"}
                    onClick={() => setSeverityFilter(sev)}
                  >
                    {sev === "all" ? "All" : sev === "error" ? "Errors" : "Warnings"}
                  </Button>
                ))}
              </div>
            </div>

            {filteredIssues.length === 0 ? (
              <div className="py-12 text-center text-sm text-emerald-700 flex flex-col items-center gap-2">
                <ShieldCheck className="h-9 w-9 text-emerald-600" />
                <p className="font-medium">No integrity issues found!</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredIssues.map((issue) => (
                  <div
                    key={issue.id}
                    className="p-4 flex items-start justify-between gap-4 hover:bg-slate-50/70"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      {issue.severity === "error" ? (
                        <XCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm text-slate-900">
                            {issue.entityName}
                          </span>
                          <Badge variant={issue.severity === "error" ? "red" : "amber"}>
                            {issue.code}
                          </Badge>
                          <Badge variant="slate">{issue.entityType}</Badge>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">{issue.message}</p>
                        <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                          ID: {issue.entityId}
                        </p>
                      </div>
                    </div>
                    <Link
                      href={issue.entityType === "place" ? "/places" : "/badges"}
                      className="text-xs font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 shrink-0"
                    >
                      Fix <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : null}
    </div>
  );
}
