import Link from "next/link";
import { pageUser } from "@/lib/auth";
import { dashboardStats } from "@/lib/stats";
import { Avatar, BreachedBadge, DueChip, LevelBadge, PageHeader, StatusBadge, fmt } from "@/components/ui";
import {
  AlertTriangleIcon,
  ArrowUpRightIcon,
  CheckCircleIcon,
  ClockIcon,
  FolderIcon,
} from "@/components/Icons";

export const dynamic = "force-dynamic";

const SHORT_CAT: Record<string, string> = {
  "Payment delay": "Payment Delay",
  "RFI or inspection delay": "RFI / Inspection Delay",
  "Drawing approval delay": "Drawing Approval Delay",
  "Land or site hindrance": "Land / Site Hindrance",
  "Utility shifting": "Utility Shifting",
  "Extension of time": "Extension of Time",
  Other: "Other",
};

const AGE_META: { key: string; label: string; color: string }[] = [
  { key: "0–7", label: "0–7 working days", color: "#2452d6" },
  { key: "8–15", label: "8–15 working days", color: "#f59e0b" },
  { key: "16–30", label: "16–30 working days", color: "#f97316" },
  { key: "30+", label: "> 30 working days", color: "#ef4444" },
];

export default async function DashboardPage() {
  const user = await pageUser("officer", "admin");
  const s = await dashboardStats(user);
  const tot = (k: "l1" | "l2" | "l3") => s.byLevelCategory.reduce((a, r) => a + r[k], 0);

  const l1 = tot("l1");
  const l2 = tot("l2");
  const l3 = tot("l3");
  const openTotal = Math.max(0, l1 + l2 + l3);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const seg = (count: number) => (openTotal > 0 ? (count / openTotal) * circumference : 0);
  const d1 = seg(l1);
  const d2 = seg(l2);
  const d3 = seg(l3);

  const totalCases = s.totals.open + s.totals.resolvedOrClosed;
  const slaHealthPct =
    totalCases > 0 ? Math.max(0, Math.round(((totalCases - s.totals.breached) / totalCases) * 100)) : 100;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="SLA Analytics"
        title="Executive Dashboard"
        sub={`${user.role === "admin" ? "Organization-wide grievances" : "Grievances you have handled"} · as of ${fmt(s.now)} IST`}
      />

      {/* Top 5 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Stat
          label="Total Grievances"
          value={s.totals.all}
          sub="In your scope"
          iconBg="bg-slate-100 text-slate-600"
          icon={<FolderIcon className="h-4 w-4" />}
        />
        <Stat
          label="Open / Active"
          value={s.totals.open}
          sub={s.totals.overdue > 0 ? `${s.totals.overdue} overdue now` : "Awaiting action or review"}
          subTone={s.totals.overdue > 0 ? "amber" : undefined}
          iconBg="bg-brand-50 text-brand-600"
          icon={<ClockIcon className="h-4 w-4" />}
        />
        <Stat
          label="Resolved / Closed"
          value={s.totals.resolvedOrClosed}
          sub={`Avg ${s.avgResolution ?? 0} working days`}
          iconBg="bg-emerald-50 text-emerald-600"
          icon={<CheckCircleIcon className="h-4 w-4" />}
        />
        <Stat
          label="Escalated"
          value={s.totals.escalated}
          sub="Moved to Level 2 or 3"
          iconBg="bg-amber-50 text-amber-600"
          icon={<ArrowUpRightIcon className="h-4 w-4" />}
        />
        <Stat
          label="SLA Breached"
          value={s.totals.breached}
          sub="Exceeded Level 3 deadline"
          tone={s.totals.breached ? "red" : undefined}
          iconBg="bg-rose-50 text-rose-600"
          icon={<AlertTriangleIcon className="h-4 w-4" />}
        />
      </div>

      {/* Twin Gridline Bar Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="h2">Grievances by Category</h2>
            <span className="text-xs font-medium text-slate-400 num">{s.totals.all} total</span>
          </div>
          <CategoryBarChart
            data={s.byCategoryAll.map((c) => ({
              label: SHORT_CAT[c.category] ?? c.category,
              value: c.total,
            }))}
          />
        </section>

        <section className="card">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="h2">Active Ageing Buckets (Working Days)</h2>
            <span className="text-xs font-medium text-slate-400 num">{s.totals.open} open</span>
          </div>
          <AgeingBarChart
            data={AGE_META.map((m) => ({
              label: m.label,
              value: s.ageing[m.key] ?? 0,
              color: m.color,
            }))}
          />
        </section>
      </div>

      {/* Recent Grievances Preview */}
      <section className="card overflow-hidden p-0">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="h2">Recent Grievances</h2>
          <Link href="/grievances" className="text-xs font-semibold text-brand-600 hover:text-brand-700 hover:underline">
            Open full list →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Subject</th>
                <th>Category</th>
                <th>Level</th>
                <th>Status</th>
                <th>Current Deadline</th>
              </tr>
            </thead>
            <tbody>
              {s.recent.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-400">
                    No grievances recorded yet.
                  </td>
                </tr>
              ) : null}
              {s.recent.map((g) => (
                <tr key={g.id} className="hover:bg-slate-50/80">
                  <td className="whitespace-nowrap">
                    <Link href={`/grievances/${g.id}`} className="font-mono text-xs font-semibold text-brand-700 hover:underline">
                      {g.number}
                    </Link>
                  </td>
                  <td className="max-w-xs">
                    <Link href={`/grievances/${g.id}`} className="line-clamp-1 font-medium text-slate-900 hover:text-brand-700">
                      {g.subject}
                    </Link>
                  </td>
                  <td className="text-xs text-slate-600">{g.category}</td>
                  <td>
                    <LevelBadge level={g.level} />
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      <StatusBadge status={g.status} />
                      {g.breached ? <BreachedBadge /> : null}
                    </div>
                  </td>
                  <td className="whitespace-nowrap">
                    <DueChip due={g.nextDueAt} now={s.now} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Deep Breakdown: Escalation Donut + Level x Category + Officer SLA Performance */}
      <div className="grid gap-6 lg:grid-cols-5">
        <section className="card flex flex-col justify-between lg:col-span-2">
          <div>
            <h2 className="h2">Open by Escalation Tier</h2>
            <p className="muted mt-0.5">Live distribution across L1, L2, and L3 officers</p>
          </div>

          <div className="my-5 flex flex-wrap items-center justify-center gap-6">
            <div className="relative h-36 w-36 shrink-0">
              <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
                <circle cx="70" cy="70" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="16" />
                {openTotal > 0 ? (
                  <>
                    <circle
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke="#2452d6"
                      strokeWidth="16"
                      strokeDasharray={`${d1} ${circumference}`}
                      strokeDashoffset={0}
                    />
                    <circle
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke="#f97316"
                      strokeWidth="16"
                      strokeDasharray={`${d2} ${circumference}`}
                      strokeDashoffset={-d1}
                    />
                    <circle
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke="#e11d48"
                      strokeWidth="16"
                      strokeDasharray={`${d3} ${circumference}`}
                      strokeDashoffset={-(d1 + d2)}
                    />
                  </>
                ) : null}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-bold text-slate-900 num">{openTotal}</span>
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Open</span>
              </div>
            </div>

            <div className="min-w-36 flex-1 space-y-2.5 text-xs">
              {[
                { label: "Level 1 · Package Eng.", count: l1, color: "bg-brand-600" },
                { label: "Level 2 · Project Dir.", count: l2, color: "bg-orange-500" },
                { label: "Level 3 · Chief Eng.", count: l3, color: "bg-rose-600" },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5">
                  <span className="flex items-center gap-2 font-medium text-slate-700">
                    <span className={`h-2.5 w-2.5 rounded-full ${row.color}`} />
                    {row.label}
                  </span>
                  <span className="font-bold text-slate-900 num">{row.count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span>Overall SLA compliance rate</span>
            <span className="font-bold text-emerald-700 num">{slaHealthPct}%</span>
          </div>
        </section>

        <section className="card overflow-hidden p-0 lg:col-span-3">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="h2">Open grievances by category &amp; level</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th className="text-right">L1</th>
                  <th className="text-right">L2</th>
                  <th className="text-right">L3</th>
                  <th className="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {s.byLevelCategory.map((r) => {
                  const rowTot = r.l1 + r.l2 + r.l3;
                  return (
                    <tr key={r.category} className="hover:bg-slate-50/80">
                      <td className="font-medium text-slate-800">{r.category}</td>
                      <td className="text-right text-slate-600 num">{r.l1 || "—"}</td>
                      <td className="text-right text-slate-600 num">{r.l2 || "—"}</td>
                      <td className="text-right text-slate-600 num">{r.l3 || "—"}</td>
                      <td className="text-right font-semibold text-slate-900 num">{rowTot || "—"}</td>
                    </tr>
                  );
                })}
                <tr className="bg-slate-50/90 font-semibold text-slate-900">
                  <td>Total open</td>
                  <td className="text-right num">{l1}</td>
                  <td className="text-right num">{l2}</td>
                  <td className="text-right num">{l3}</td>
                  <td className="text-right text-brand-700 num">{s.totals.open}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Officer Performance */}
      <section className="card overflow-hidden p-0">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="h2">Officer SLA performance &amp; breach rate</h2>
          <p className="muted mt-0.5">
            Share of finished assignments where an officer missed the deadline, triggering escalation or Level 3 breach.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Officer</th>
                <th className="text-right">Finished</th>
                <th className="text-right">Missed</th>
                <th>Breach rate</th>
                <th className="text-right">Currently holding</th>
              </tr>
            </thead>
            <tbody>
              {s.officers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-slate-400">
                    No officer assignment data recorded yet.
                  </td>
                </tr>
              ) : null}
              {s.officers.map((o) => (
                <tr key={o.id} className="hover:bg-slate-50/80">
                  <td>
                    <div className="flex items-center gap-2.5">
                      <Avatar name={o.name} tone="slate" />
                      <span className="font-medium text-slate-900">{o.name}</span>
                    </div>
                  </td>
                  <td className="text-right font-medium num">{o.handled}</td>
                  <td className="text-right font-medium num">{o.missed}</td>
                  <td>
                    <div className="flex items-center gap-2.5">
                      <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${
                            o.breachRate >= 50 ? "bg-red-500" : o.breachRate > 0 ? "bg-amber-400" : "bg-emerald-500"
                          }`}
                          style={{ width: `${Math.min(100, o.breachRate)}%` }}
                        />
                      </div>
                      <span
                        className={`badge num ${
                          o.breachRate >= 50
                            ? "bg-red-50 text-red-700 ring-red-200"
                            : o.breachRate > 0
                              ? "bg-amber-50 text-amber-800 ring-amber-200"
                              : "bg-emerald-50 text-emerald-700 ring-emerald-200"
                        }`}
                      >
                        {o.breachRate}%
                      </span>
                    </div>
                  </td>
                  <td className="text-right font-semibold text-slate-900 num">{o.open}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  sub,
  tone,
  subTone,
  iconBg,
  icon,
}: {
  label: string;
  value: number | string;
  sub: string;
  tone?: "red";
  subTone?: "amber";
  iconBg: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="label mb-0">{label}</div>
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconBg}`}>{icon}</span>
      </div>
      <div className={`mt-2.5 text-3xl font-bold tracking-tight num ${tone === "red" ? "text-red-600" : "text-slate-900"}`}>
        {value}
      </div>
      <div className={`mt-1.5 text-xs ${subTone === "amber" ? "font-medium text-amber-600" : "text-slate-500"}`}>{sub}</div>
    </div>
  );
}

function niceTicks(maxVal: number) {
  const top = Math.max(4, Math.ceil(maxVal / 4) * 4);
  return { top, ticks: [0, top * 0.25, top * 0.5, top * 0.75, top] };
}

function CategoryBarChart({ data }: { data: { label: string; value: number }[] }) {
  const W = 540;
  const H = 250;
  const pad = { top: 18, right: 16, bottom: 64, left: 32 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;
  const maxV = Math.max(0, ...data.map((d) => d.value));
  const { top, ticks } = niceTicks(maxV);
  const step = plotW / data.length;
  const barW = Math.min(34, step * 0.56);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible" role="img" aria-label="Grievances by Category">
      {/* Horizontal dashed gridlines & Y ticks */}
      {ticks.map((tk) => {
        const y = pad.top + plotH - (tk / top) * plotH;
        return (
          <g key={tk}>
            <line
              x1={pad.left}
              y1={y}
              x2={W - pad.right}
              y2={y}
              stroke={tk === 0 ? "#cbd5e1" : "#e2e8f0"}
              strokeDasharray={tk === 0 ? undefined : "3 3"}
            />
            <text x={pad.left - 8} y={y + 3.5} textAnchor="end" fontSize="10" fill="#64748b">
              {tk}
            </text>
          </g>
        );
      })}
      <line x1={pad.left} y1={pad.top} x2={pad.left} y2={pad.top + plotH} stroke="#cbd5e1" />

      {/* Vertical dashed gridlines, bars, angled labels */}
      {data.map((d, i) => {
        const cx = pad.left + step * (i + 0.5);
        const h = (d.value / top) * plotH;
        const y = pad.top + plotH - h;
        return (
          <g key={d.label}>
            <line x1={cx} y1={pad.top} x2={cx} y2={pad.top + plotH} stroke="#f1f5f9" strokeDasharray="3 3" />
            {d.value > 0 ? (
              <>
                <rect x={cx - barW / 2} y={y} width={barW} height={h} rx={5} fill="#2452d6" />
                <text x={cx} y={y - 5} textAnchor="middle" fontSize="10" fontWeight="600" fill="#1e293b">
                  {d.value}
                </text>
              </>
            ) : null}
            <line x1={cx} y1={pad.top + plotH} x2={cx} y2={pad.top + plotH + 4} stroke="#94a3b8" />
            <text
              x={cx}
              y={pad.top + plotH + 14}
              textAnchor="end"
              fontSize="10"
              fill="#475569"
              transform={`rotate(-18 ${cx} ${pad.top + plotH + 14})`}
            >
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function AgeingBarChart({ data }: { data: { label: string; value: number; color: string }[] }) {
  const W = 540;
  const H = 250;
  const pad = { top: 18, right: 16, bottom: 44, left: 32 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;
  const maxV = Math.max(0, ...data.map((d) => d.value));
  const { top, ticks } = niceTicks(maxV);
  const step = plotW / data.length;
  const barW = Math.min(48, step * 0.48);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible" role="img" aria-label="Active Ageing Buckets">
      {ticks.map((tk) => {
        const y = pad.top + plotH - (tk / top) * plotH;
        return (
          <g key={tk}>
            <line
              x1={pad.left}
              y1={y}
              x2={W - pad.right}
              y2={y}
              stroke={tk === 0 ? "#cbd5e1" : "#e2e8f0"}
              strokeDasharray={tk === 0 ? undefined : "3 3"}
            />
            <text x={pad.left - 8} y={y + 3.5} textAnchor="end" fontSize="10" fill="#64748b">
              {tk}
            </text>
          </g>
        );
      })}
      <line x1={pad.left} y1={pad.top} x2={pad.left} y2={pad.top + plotH} stroke="#cbd5e1" />

      {data.map((d, i) => {
        const cx = pad.left + step * (i + 0.5);
        const h = (d.value / top) * plotH;
        const y = pad.top + plotH - h;
        return (
          <g key={d.label}>
            <line x1={cx} y1={pad.top} x2={cx} y2={pad.top + plotH} stroke="#f1f5f9" strokeDasharray="3 3" />
            {d.value > 0 ? (
              <>
                <rect x={cx - barW / 2} y={y} width={barW} height={h} rx={5} fill={d.color} />
                <text x={cx} y={y - 5} textAnchor="middle" fontSize="10" fontWeight="600" fill="#1e293b">
                  {d.value}
                </text>
              </>
            ) : null}
            <line x1={cx} y1={pad.top + plotH} x2={cx} y2={pad.top + plotH + 4} stroke="#94a3b8" />
            <text x={cx} y={pad.top + plotH + 18} textAnchor="middle" fontSize="10.5" fill="#475569">
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
