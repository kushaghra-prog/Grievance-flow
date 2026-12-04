"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "@/components/client";
import { Avatar } from "@/components/ui";
import {
  BellIcon,
  BrandMark,
  CalendarIcon,
  ChartBarIcon,
  ClockIcon,
  FileTextIcon,
  GitBranchIcon,
  InfoIcon,
  LogOutIcon,
  MenuIcon,
  PackageIcon,
  PlusCircleIcon,
  ScrollTextIcon,
  SlidersIcon,
  UserCheckIcon,
  UsersIcon,
  XIcon,
} from "@/components/Icons";
import type { Config, Role } from "@/lib/types";

interface ShellProps {
  user: {
    name: string;
    role: Role;
    subtitle: string;
  };
  unread: number;
  testClockEnabled: boolean;
  clockOffset: number;
  nowIst: string;
  config: Config;
  children: React.ReactNode;
}

type NavKey =
  | "grievances"
  | "new"
  | "dashboard"
  | "notifications"
  | "users"
  | "packages"
  | "routing"
  | "holidays"
  | "leaves"
  | "settings"
  | "audit"
  | "clock";

function NavIcon({ k, className }: { k: NavKey; className?: string }) {
  switch (k) {
    case "grievances":
      return <FileTextIcon className={className} />;
    case "new":
      return <PlusCircleIcon className={className} />;
    case "dashboard":
      return <ChartBarIcon className={className} />;
    case "notifications":
      return <BellIcon className={className} />;
    case "users":
      return <UsersIcon className={className} />;
    case "packages":
      return <PackageIcon className={className} />;
    case "routing":
      return <GitBranchIcon className={className} />;
    case "holidays":
      return <CalendarIcon className={className} />;
    case "leaves":
      return <UserCheckIcon className={className} />;
    case "settings":
      return <SlidersIcon className={className} />;
    case "audit":
      return <ScrollTextIcon className={className} />;
    case "clock":
      return <ClockIcon className={className} />;
  }
}

export default function AppShell({ user, unread, testClockEnabled, clockOffset, nowIst, config, children }: ShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const primary: { href: string; label: string; icon: NavKey; badge?: number }[] = [
    { href: "/grievances", label: "Grievances", icon: "grievances" },
    ...(user.role !== "contractor" ? [{ href: "/dashboard", label: "Dashboard", icon: "dashboard" as const }] : []),
    { href: "/notifications", label: "Notifications", icon: "notifications", badge: unread },
  ];

  const admin: { href: string; label: string; icon: NavKey }[] = [
    { href: "/admin/users", label: "Users", icon: "users" },
    { href: "/admin/packages", label: "Packages", icon: "packages" },
    { href: "/admin/routing", label: "Routing", icon: "routing" },
    { href: "/admin/holidays", label: "Holidays", icon: "holidays" },
    { href: "/admin/leaves", label: "Officer leave", icon: "leaves" },
    { href: "/admin/settings", label: "Settings", icon: "settings" },
    { href: "/admin/audit", label: "Audit log", icon: "audit" },
    ...(testClockEnabled ? [{ href: "/admin/clock", label: "Test clock", icon: "clock" as const }] : []),
  ];

  const isActive = (href: string) => {
    if (href === "/grievances") {
      return pathname === "/grievances" || (pathname.startsWith("/grievances/") && pathname !== "/grievances/new");
    }
    return pathname === href || pathname.startsWith(href + "/");
  };

  const currentTitle =
    [
      ...(user.role === "contractor" ? [{ href: "/grievances/new", label: "Raise Grievance" }] : []),
      ...primary,
      ...admin,
    ].find((i) => isActive(i.href))?.label ?? "Portal";

  async function signOut() {
    setSigningOut(true);
    try {
      await api("/api/auth/logout", "POST");
    } finally {
      window.location.href = "/login";
    }
  }

  const activeVariants = (["A", "B", "C", "D"] as const).filter((k) => config.variants[k]);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0b152a] text-slate-300">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <Link href="/grievances" onClick={() => setMobileOpen(false)} className="group flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md shadow-brand-950/50 ring-1 ring-white/15 transition group-hover:scale-105">
            <BrandMark className="h-5 w-5" />
          </span>
          <div className="leading-tight">
            <div className="text-sm font-bold tracking-tight text-white">Grievance Portal</div>
            <div className="text-[11px] font-medium text-slate-400">Road Works SLA Suite</div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <XIcon className="h-5 w-5" />
        </button>
      </div>

      {user.role === "contractor" ? (
        <div className="px-4 pt-4">
          <Link
            href="/grievances/new"
            onClick={() => setMobileOpen(false)}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-3.5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-brand-950/40 ring-1 ring-white/15 transition hover:bg-brand-500"
          >
            <PlusCircleIcon className="h-4 w-4" />
            Raise grievance
          </Link>
        </div>
      ) : null}

      <div className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        <div>
          <div className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-500">Workspace</div>
          <nav className="space-y-1">
            {primary.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`group flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition ${
                    active
                      ? "bg-white/10 text-white shadow-xs ring-1 ring-white/10"
                      : "text-slate-300/85 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <NavIcon k={item.icon} className={`h-4 w-4 ${active ? "text-brand-400" : "text-slate-400 group-hover:text-slate-200"}`} />
                    {item.label}
                  </span>
                  {item.badge ? (
                    <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-brand-500 px-1.5 py-0.5 text-[10px] font-bold text-white num">
                      {item.badge}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>
        </div>

        {user.role === "admin" ? (
          <div>
            <div className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-500">Administration</div>
            <nav className="space-y-1">
              {admin.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
                      active
                        ? "bg-white/10 text-white shadow-xs ring-1 ring-white/10"
                        : "text-slate-300/85 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <NavIcon k={item.icon} className={`h-4 w-4 ${active ? "text-brand-400" : "text-slate-400 group-hover:text-slate-200"}`} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        ) : null}
      </div>

      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-xl bg-white/5 p-2.5 ring-1 ring-white/8">
          <Avatar name={user.name} tone="dark" />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-sm font-semibold text-white">{user.name}</div>
            <div className="truncate text-[11px] text-slate-400">{user.subtitle}</div>
          </div>
          <button
            type="button"
            onClick={signOut}
            disabled={signingOut}
            title="Sign out"
            aria-label="Sign out"
            suppressHydrationWarning
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
          >
            <LogOutIcon className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f6f8fb] lg:flex">
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64 lg:border-r lg:border-slate-900/10">
        {sidebarContent}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <div className="fixed inset-y-0 left-0 w-72 shadow-2xl">{sidebarContent}</div>
        </div>
      ) : null}

      <div className="flex min-h-screen flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                suppressHydrationWarning
                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 lg:hidden"
                aria-label="Open navigation"
              >
                <MenuIcon className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2 text-sm">
                <span className="font-semibold text-slate-900">{currentTitle}</span>
                <span className="hidden text-slate-300 sm:inline">/</span>
                <span className="hidden text-xs font-medium capitalize text-slate-500 sm:inline">{user.role} workspace</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPolicyOpen(true)}
                suppressHydrationWarning
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
                title="View active SLA policy & escalation rules"
              >
                <InfoIcon className="h-3.5 w-3.5 text-brand-600" />
                <span className="hidden sm:inline">SLA Policy</span>
              </button>

              <span className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600 md:inline-flex num">
                <ClockIcon className="h-3.5 w-3.5 text-slate-400" />
                {nowIst} IST
              </span>

              <Link
                href="/notifications"
                className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                title="Notifications"
                aria-label="Notifications"
              >
                <BellIcon className="h-4 w-4" />
                {unread > 0 ? (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white num">
                    {unread > 99 ? "99+" : unread}
                  </span>
                ) : null}
              </Link>
            </div>
          </div>

          {clockOffset !== 0 ? (
            <div className="border-t border-amber-200 bg-amber-50 px-4 py-1.5 text-center text-xs font-medium text-amber-900">
              <span>
                Test clock active — simulated time is <strong className="font-semibold num">{nowIst} IST</strong>
              </span>
              {user.role === "admin" ? (
                <>
                  {" · "}
                  <Link href="/admin/clock" className="font-semibold text-amber-950 underline underline-offset-2 hover:text-amber-800">
                    Adjust clock
                  </Link>
                </>
              ) : null}
            </div>
          ) : null}
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>

      {/* Live SLA Policy Modal */}
      {policyOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          onClick={() => setPolicyOpen(false)}
        >
          <div className="card w-full max-w-xl space-y-5 p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-widest text-brand-600">Live System Configuration</div>
                <h2 className="h2 text-lg">SLA &amp; Escalation Policy</h2>
              </div>
              <button
                type="button"
                onClick={() => setPolicyOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="text-[11px] font-semibold uppercase text-slate-500">L1 Ack</div>
                <div className="mt-1 text-lg font-bold text-slate-900 num">{config.sla.l1Ack} wd</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="text-[11px] font-semibold uppercase text-slate-500">L1 Resolve</div>
                <div className="mt-1 text-lg font-bold text-slate-900 num">{config.sla.l1Resolve} wd</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="text-[11px] font-semibold uppercase text-slate-500">L2 Resolve</div>
                <div className="mt-1 text-lg font-bold text-slate-900 num">{config.sla.l2} wd</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="text-[11px] font-semibold uppercase text-slate-500">L3 Resolve</div>
                <div className="mt-1 text-lg font-bold text-slate-900 num">{config.sla.l3} wd</div>
              </div>
            </div>

            <div className="space-y-2 text-xs leading-relaxed text-slate-600">
              <p>
                <strong>Working-Day Calendar (IST):</strong> Deadlines exclude Sundays, 2nd &amp; 4th Saturdays, and configured
                national holidays. Requests for contractor information pause the SLA clock until the contractor replies.
              </p>
              <p>
                <strong>Auto-Closure:</strong> Resolved grievances close automatically after{" "}
                <strong className="num">{config.autoCloseDays} working days</strong> if not disputed or accepted.
              </p>
            </div>

            <div className="border-t border-slate-100 pt-3">
              <div className="label mb-2">Active Policy Variants</div>
              {activeVariants.length === 0 ? (
                <span className="text-xs text-slate-500">Standard baseline workflow (Variants A–D are currently off).</span>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {activeVariants.map((k) => (
                    <span key={k} className="badge bg-brand-50 text-brand-700 ring-brand-200">
                      Variant {k} enabled
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
