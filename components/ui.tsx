import type { Status } from "@/lib/types";
import { AlertTriangleIcon, ClockIcon } from "./Icons";

const TZ = "Asia/Kolkata";

export function fmt(iso: string | Date | null | undefined, withTime = true) {
  if (!iso) return "—";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: TZ,
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}),
  }).format(d);
}

export function rupees(n: number | null | undefined) {
  if (n == null) return "—";
  return "₹" + n.toLocaleString("en-IN");
}

const STATUS_STYLE: Record<Status, { pill: string; dot: string }> = {
  Submitted: { pill: "bg-slate-100 text-slate-700 ring-slate-200", dot: "bg-slate-500" },
  Acknowledged: { pill: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500" },
  "Under review": { pill: "bg-indigo-50 text-indigo-700 ring-indigo-200", dot: "bg-indigo-500" },
  "Awaiting contractor": { pill: "bg-amber-50 text-amber-800 ring-amber-200", dot: "bg-amber-500" },
  Resolved: { pill: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  Closed: { pill: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400" },
  Reopened: { pill: "bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-200", dot: "bg-fuchsia-500" },
};

export function StatusBadge({ status }: { status: Status }) {
  const s = STATUS_STYLE[status];
  return (
    <span className={`badge ${s.pill}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {status}
    </span>
  );
}

export function LevelBadge({ level }: { level: number }) {
  const c =
    level === 1
      ? "bg-slate-100 text-slate-700 ring-slate-200"
      : level === 2
        ? "bg-orange-50 text-orange-800 ring-orange-200"
        : "bg-rose-50 text-rose-800 ring-rose-200";
  return <span className={`badge font-mono text-[11px] font-semibold ${c}`}>L{level}</span>;
}

export function BreachedBadge() {
  return (
    <span className="badge bg-red-600 text-white ring-red-700 shadow-2xs">
      <AlertTriangleIcon className="h-3 w-3" />
      Breached
    </span>
  );
}

export function DueChip({ due, now }: { due: string | null; now: string }) {
  if (!due) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
        Clock stopped
      </span>
    );
  }
  const ms = new Date(due).getTime() - new Date(now).getTime();
  const hours = Math.round(ms / 3_600_000);
  const overdue = ms < 0;
  const txt = overdue
    ? `Overdue ${Math.abs(hours) >= 48 ? Math.round(-hours / 24) + "d" : -hours + "h"}`
    : hours >= 48
      ? `In ${Math.round(hours / 24)}d`
      : `In ${hours}h`;
  return (
    <div className="inline-flex flex-col gap-0.5">
      <span
        className={`inline-flex items-center gap-1 text-xs font-semibold num ${
          overdue ? "text-red-600" : hours < 24 ? "text-amber-600" : "text-slate-700"
        }`}
      >
        <ClockIcon className="h-3.5 w-3.5 shrink-0" />
        {txt}
      </span>
      <span className="text-[11px] text-slate-400 num">{fmt(due)}</span>
    </div>
  );
}

export function Avatar({ name, tone = "brand" }: { name: string; tone?: "brand" | "slate" | "dark" }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
  const style =
    tone === "dark"
      ? "bg-brand-500/20 text-brand-200 ring-brand-400/30"
      : tone === "slate"
        ? "bg-slate-100 text-slate-700 ring-slate-200"
        : "bg-brand-50 text-brand-700 ring-brand-200";
  return (
    <span
      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ring-1 ring-inset ${style}`}
    >
      {initials || "?"}
    </span>
  );
}

export function PageHeader({
  title,
  children,
  sub,
  eyebrow,
}: {
  title: string;
  sub?: React.ReactNode;
  eyebrow?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/70 pb-5">
      <div className="min-w-0">
        {eyebrow ? (
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-widest text-brand-600">{eyebrow}</div>
        ) : null}
        <h1 className="h1">{title}</h1>
        {sub ? <div className="muted mt-1 max-w-3xl">{sub}</div> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2.5">{children}</div> : null}
    </div>
  );
}
