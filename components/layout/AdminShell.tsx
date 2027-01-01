"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Map as MapIcon,
  MapPin,
  CalendarDays,
  Award,
  MessageSquareWarning,
  Route,
  Megaphone,
  ShieldCheck,
  ClipboardList,
  LogOut,
  Menu,
  X,
  Loader2,
} from "lucide-react";
import { useAdminAuth } from "@/components/auth/AdminAuthProvider";
import { cn } from "@/lib/utils";

const NAV_GROUPS = [
  {
    label: "General",
    items: [
      { href: "/", label: "Overview", icon: LayoutDashboard },
      { href: "/users", label: "Users", icon: Users },
    ],
  },
  {
    label: "Sarawak Catalogue",
    items: [
      { href: "/towns", label: "Towns (22)", icon: MapIcon },
      { href: "/places", label: "Places", icon: MapPin },
      { href: "/events", label: "Events", icon: CalendarDays },
      { href: "/badges", label: "Passport Badges", icon: Award },
    ],
  },
  {
    label: "Community & Comms",
    items: [
      { href: "/moderation", label: "Social Moderation", icon: MessageSquareWarning },
      { href: "/itineraries", label: "Public Itineraries", icon: Route },
      { href: "/announcements", label: "Announcements", icon: Megaphone },
    ],
  },
  {
    label: "Operations",
    items: [
      { href: "/catalogue", label: "Health & Export", icon: ShieldCheck },
      { href: "/audit-logs", label: "Audit Log", icon: ClipboardList },
    ],
  },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { admin, loading, signOutAdmin } = useAdminAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Close drawer on route change and lock body scroll while open (Android back-nav friendly)
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  // Always render {children} (required for Next.js instant-navigation validation);
  // while the admin session is being verified (or redirecting), hide them behind a gate.
  if (loading || !admin) {
    return (
      <>
        {loading && (
          <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 gap-3">
            <Loader2 className="h-7 w-7 animate-spin text-emerald-700" />
            <p className="text-sm text-slate-500">Verifying administrator session...</p>
          </div>
        )}
        <div hidden aria-hidden="true">
          {children}
        </div>
      </>
    );
  }

  const sidebarContent = (
    <div className="flex flex-col h-full max-h-dvh bg-slate-950 text-slate-200 w-72 max-w-[85vw] lg:w-64 shrink-0">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800/80">
        <Link href="/" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
          <Image
            src="/app_icon.png"
            alt="Trippii logo"
            width={32}
            height={32}
            className="h-8 w-8 rounded-lg object-cover shrink-0"
            priority
          />
          <div>
            <span className="font-bold text-white tracking-tight block leading-none">
              Trippii Admin
            </span>
            <span className="text-[11px] text-slate-400">Sarawak Console</span>
          </div>
        </Link>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition",
                      active
                        ? "bg-emerald-600/20 text-emerald-300 border border-emerald-500/30"
                        : "text-slate-300 hover:bg-slate-800/80 hover:text-white border border-transparent"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-slate-800/80">
        <div className="px-3 py-2 rounded-lg bg-slate-900/90 border border-slate-800 mb-2">
          <p className="text-xs font-medium text-white truncate">{admin.name}</p>
          <p className="text-[11px] text-slate-400 truncate">{admin.email}</p>
        </div>
        <button
          onClick={signOutAdmin}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-rose-950/60 hover:border-rose-800/60 border border-slate-800 transition cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:fixed lg:inset-y-0 lg:left-0 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 flex">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        <header className="sticky top-0 z-20 h-14 bg-white/90 backdrop-blur border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-xs font-medium text-slate-500 hidden sm:inline">
              Trippii Operations &bull; Sarawak, Malaysia
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Admin Verified
            </span>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}
