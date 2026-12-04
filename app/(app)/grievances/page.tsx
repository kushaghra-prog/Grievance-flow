import Link from "next/link";
import type { Filter } from "mongodb";
import { pageUser } from "@/lib/auth";
import { cols } from "@/lib/db";
import { now } from "@/lib/clock";
import { OPEN_STATUSES, visibilityFilter } from "@/lib/grievances";
import { CATEGORIES, STATUSES, type GrievanceDoc } from "@/lib/types";
import { Avatar, BreachedBadge, DueChip, LevelBadge, PageHeader, StatusBadge, fmt, rupees } from "@/components/ui";
import { AlertTriangleIcon, ArrowRightIcon, ClockIcon, DownloadIcon, FileTextIcon, PlusCircleIcon, SearchIcon } from "@/components/Icons";

export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | undefined>>;

export default async function GrievanceList({ searchParams }: { searchParams: SP }) {
  const user = await pageUser();
  const sp = await searchParams;
  const { grievances, packages } = await cols();
  const nowDate = await now();
  const t = nowDate.toISOString();

  const vis = visibilityFilter(user);
  const and: Filter<GrievanceDoc>[] = [vis];
  const view = sp.view ?? (user.role === "officer" ? "mine" : "all");
  if (view === "mine" && user.role === "officer") and.push({ currentOfficerId: user._id, status: { $in: OPEN_STATUSES } });
  if (view === "open") and.push({ status: { $in: OPEN_STATUSES } });
  if (view === "overdue") and.push({ nextDueAt: { $lt: nowDate } });
  if (view === "breached") and.push({ breached: true });
  if (sp.status && STATUSES.includes(sp.status as never)) and.push({ status: sp.status as GrievanceDoc["status"] });
  if (sp.category && CATEGORIES.includes(sp.category as never)) and.push({ category: sp.category as GrievanceDoc["category"] });
  if (sp.level && ["1", "2", "3"].includes(sp.level)) and.push({ level: Number(sp.level) as 1 | 2 | 3 });
  if (sp.pkg) and.push({ packageCode: sp.pkg });
  if (sp.q) {
    const rx = new RegExp(sp.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    and.push({ $or: [{ number: rx }, { subject: rx }, { reference: rx }, { company: rx }] });
  }

  const [list, pkgs, totalCount, openCount, overdueCount, breachedCount] = await Promise.all([
    grievances.find({ $and: and }).sort({ createdAt: -1 }).limit(300).toArray(),
    packages.find(user.role === "contractor" ? { company: user.company ?? "" } : {}).sort({ code: 1 }).toArray(),
    grievances.countDocuments(vis),
    grievances.countDocuments({ $and: [vis, { status: { $in: OPEN_STATUSES } }] }),
    grievances.countDocuments({ $and: [vis, { nextDueAt: { $lt: nowDate } }] }),
    grievances.countDocuments({ $and: [vis, { breached: true }] }),
  ]);

  const tabs: [string, string][] = [
    ...(user.role === "officer" ? ([["mine", "My queue"]] as [string, string][]) : []),
    ["open", "Open"],
    ["overdue", "Overdue"],
    ["breached", "Breached"],
    ["all", "All"],
  ];

  const cleanParams = Object.fromEntries(Object.entries(sp).filter(([, v]) => v !== undefined && v !== "")) as Record<string, string>;
  const qs = (patch: Record<string, string>) => "?" + new URLSearchParams({ ...cleanParams, ...patch }).toString();
  const hasFilters = Boolean(sp.q || sp.status || sp.category || sp.level || sp.pkg);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={user.role === "contractor" ? user.company ?? "Contractor Portal" : "Operations Queue"}
        title="Grievances"
        sub={
          user.role === "contractor"
            ? `Showing grievances submitted by ${user.company}`
            : "Monitor active SLAs, review submissions, and track escalations across packages."
        }
      >
        <a href="/api/export/register" className="btn-secondary">
          <DownloadIcon className="h-4 w-4 text-slate-500" />
          Export register
        </a>
        {user.role === "contractor" ? (
          <Link href="/grievances/new" className="btn-primary">
            <PlusCircleIcon className="h-4 w-4" />
            Raise grievance
          </Link>
        ) : null}
      </PageHeader>

      {/* Clickable Queue Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href={qs({ view: "all" })}
          className={`card flex items-center justify-between p-4 transition hover:-translate-y-0.5 hover:border-slate-300 ${
            view === "all" ? "border-brand-300 ring-2 ring-brand-500/20" : ""
          }`}
        >
          <div>
            <div className="label mb-0.5">Total visible</div>
            <div className="text-2xl font-bold text-slate-900 num">{totalCount}</div>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
            <FileTextIcon className="h-5 w-5" />
          </span>
        </Link>
        <Link
          href={qs({ view: "open" })}
          className={`card flex items-center justify-between p-4 transition hover:-translate-y-0.5 hover:border-brand-300 ${
            view === "open" ? "border-brand-300 ring-2 ring-brand-500/20" : ""
          }`}
        >
          <div>
            <div className="label mb-0.5">Open active</div>
            <div className="text-2xl font-bold text-brand-700 num">{openCount}</div>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <ClockIcon className="h-5 w-5" />
          </span>
        </Link>
        <Link
          href={qs({ view: "overdue" })}
          className={`card flex items-center justify-between p-4 transition hover:-translate-y-0.5 hover:border-amber-300 ${
            view === "overdue" ? "border-amber-400 ring-2 ring-amber-400/25" : ""
          }`}
        >
          <div>
            <div className="label mb-0.5">Overdue now</div>
            <div className={`text-2xl font-bold num ${overdueCount ? "text-amber-600" : "text-slate-900"}`}>{overdueCount}</div>
          </div>
          <span
            className={`flex h-10 w-10 items-center justify-center rounded-xl ${
              overdueCount ? "bg-amber-50 text-amber-600" : "bg-slate-100 text-slate-500"
            }`}
          >
            <ClockIcon className="h-5 w-5" />
          </span>
        </Link>
        <Link
          href={qs({ view: "breached" })}
          className={`card flex items-center justify-between p-4 transition hover:-translate-y-0.5 hover:border-red-300 ${
            view === "breached" ? "border-red-400 ring-2 ring-red-500/20" : ""
          }`}
        >
          <div>
            <div className="label mb-0.5">Breached (L3)</div>
            <div className={`text-2xl font-bold num ${breachedCount ? "text-red-600" : "text-slate-900"}`}>{breachedCount}</div>
          </div>
          <span
            className={`flex h-10 w-10 items-center justify-center rounded-xl ${
              breachedCount ? "bg-red-50 text-red-600" : "bg-slate-100 text-slate-500"
            }`}
          >
            <AlertTriangleIcon className="h-5 w-5" />
          </span>
        </Link>
      </div>

      {/* View Tabs & Filter Card */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200/90 bg-white p-1 shadow-2xs">
            {tabs.map(([k, label]) => (
              <Link
                key={k}
                href={qs({ view: k })}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  view === k ? "bg-brand-600 text-white shadow-2xs" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                {label}
              </Link>
            ))}
          </div>
          <div className="text-xs font-medium text-slate-500 num">
            Showing <span className="font-semibold text-slate-800">{list.length}</span> {list.length === 1 ? "record" : "records"}
          </div>
        </div>

        <form className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
          <input type="hidden" name="view" value={view} />
          <div className="relative lg:col-span-2">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input name="q" defaultValue={sp.q ?? ""} placeholder="Search number, subject, reference..." className="input pl-10" suppressHydrationWarning />
          </div>
          <select name="status" defaultValue={sp.status ?? ""} className="input" suppressHydrationWarning>
            <option value="">Any status</option>
            {STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select name="category" defaultValue={sp.category ?? ""} className="input" suppressHydrationWarning>
            <option value="">Any category</option>
            {CATEGORIES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select name="level" defaultValue={sp.level ?? ""} className="input" suppressHydrationWarning>
            <option value="">Any level</option>
            <option value="1">Level 1</option>
            <option value="2">Level 2</option>
            <option value="3">Level 3</option>
          </select>
          <div className="flex gap-2">
            <select name="pkg" defaultValue={sp.pkg ?? ""} className="input" suppressHydrationWarning>
              <option value="">Any package</option>
              {pkgs.map((p) => (
                <option key={p.code}>{p.code}</option>
              ))}
            </select>
            <button className="btn-primary shrink-0 px-3.5" suppressHydrationWarning>Filter</button>
          </div>
          {hasFilters ? (
            <div className="flex items-center justify-end sm:col-span-2 lg:col-span-6">
              <Link href={`?view=${view}`} className="text-xs font-medium text-brand-600 hover:text-brand-700 hover:underline">
                Clear active filters
              </Link>
            </div>
          ) : null}
        </form>
      </div>

      {/* Table */}
      <div className="card overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Grievance</th>
                <th>Subject &amp; Category</th>
                {user.role !== "contractor" ? <th>Contractor</th> : null}
                <th>Amount</th>
                <th>Status</th>
                <th>Assigned Officer</th>
                <th>Current Deadline</th>
                <th>Raised</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {list.length === 0 ? (
                <tr>
                  <td colSpan={user.role !== "contractor" ? 9 : 8} className="py-14 text-center">
                    <div className="mx-auto flex max-w-xs flex-col items-center">
                      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                        <FileTextIcon className="h-6 w-6" />
                      </span>
                      <div className="text-sm font-semibold text-slate-700">No grievances found</div>
                      <p className="mt-1 text-xs text-slate-500">
                        {hasFilters ? "Try adjusting or clearing your search filters." : "No records match this queue view."}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : null}
              {list.map((g) => {
                const isOverdue = Boolean(g.nextDueAt && g.nextDueAt.getTime() < nowDate.getTime());
                const accent = g.breached
                  ? "border-l-4 border-l-red-500"
                  : isOverdue
                    ? "border-l-4 border-l-amber-400"
                    : "";
                return (
                  <tr key={g._id.toHexString()} className={`group transition hover:bg-slate-50/90 ${accent}`}>
                    <td className="whitespace-nowrap">
                      <Link
                        href={`/grievances/${g._id.toHexString()}`}
                        className="font-mono text-xs font-semibold text-brand-700 hover:text-brand-800 hover:underline"
                      >
                        {g.number}
                      </Link>
                      <div className="mt-1">
                        <span className="inline-flex rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-600">
                          {g.packageCode}
                        </span>
                      </div>
                    </td>
                    <td className="min-w-[15rem] max-w-sm">
                      <Link
                        href={`/grievances/${g._id.toHexString()}`}
                        className="line-clamp-2 font-medium text-slate-900 group-hover:text-brand-700"
                      >
                        {g.subject}
                      </Link>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span>{g.category}</span>
                        {g.reference ? (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-500">
                            Ref: {g.reference}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    {user.role !== "contractor" ? <td className="text-xs font-medium text-slate-700">{g.company}</td> : null}
                    <td className="whitespace-nowrap text-xs font-medium text-slate-800 num">{rupees(g.amount)}</td>
                    <td>
                      <div className="flex flex-wrap gap-1.5">
                        <StatusBadge status={g.status} />
                        {g.breached ? <BreachedBadge /> : null}
                      </div>
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <Avatar name={g.currentOfficerName} tone="slate" />
                        <div className="leading-tight">
                          <div className="text-xs font-medium text-slate-800">{g.currentOfficerName}</div>
                          <div className="mt-0.5">
                            <LevelBadge level={g.level} />
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap">
                      <DueChip due={g.nextDueAt ? g.nextDueAt.toISOString() : null} now={t} />
                    </td>
                    <td className="whitespace-nowrap text-xs text-slate-500 num">{fmt(g.createdAt)}</td>
                    <td className="whitespace-nowrap text-right">
                      <Link
                        href={`/grievances/${g._id.toHexString()}`}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-400 transition group-hover:bg-brand-50 group-hover:text-brand-700"
                        aria-label={`Open ${g.number}`}
                      >
                        Open
                        <ArrowRightIcon className="h-3.5 w-3.5" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
