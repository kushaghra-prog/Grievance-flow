import { cols } from "./db";
import { now as clockNow } from "./clock";
import { getCalendar } from "./config";
import { OPEN_STATUSES, visibilityFilter } from "./grievances";
import { CATEGORIES, type SessionUser } from "./types";
import { ageingBucket, workingDaysBetween } from "./workcal";

export async function dashboardStats(user: SessionUser) {
  const { grievances } = await cols();
  const t = await clockNow();
  const cal = await getCalendar();
  const filter = visibilityFilter(user);
  const all = await grievances
    .find(filter, {
      projection: {
        number: 1,
        subject: 1,
        status: 1,
        level: 1,
        category: 1,
        createdAt: 1,
        firstResolvedAt: 1,
        assignments: 1,
        breached: 1,
        nextDueAt: 1,
      },
    })
    .sort({ createdAt: -1 })
    .toArray();

  const open = all.filter((g) => OPEN_STATUSES.includes(g.status));

  // Open by level x category
  const byLevelCategory = CATEGORIES.map((category) => ({
    category,
    l1: open.filter((g) => g.category === category && g.level === 1).length,
    l2: open.filter((g) => g.category === category && g.level === 2).length,
    l3: open.filter((g) => g.category === category && g.level === 3).length,
  }));

  // All grievances by category (for bar chart)
  const byCategoryAll = CATEGORIES.map((category) => ({
    category,
    total: all.filter((g) => g.category === category).length,
    open: open.filter((g) => g.category === category).length,
  }));

  // Ageing of open grievances, in working days since submission
  const ageing: Record<string, number> = { "0–7": 0, "8–15": 0, "16–30": 0, "30+": 0 };
  for (const g of open) ageing[ageingBucket(workingDaysBetween(g.createdAt, t, cal))]++;

  // Breach rate per officer: assignments that ended in escalation or breach / assignments that ended
  const per = new Map<string, { name: string; handled: number; missed: number; open: number }>();
  for (const g of all) {
    for (const a of g.assignments) {
      const k = a.officerId.toHexString();
      const row = per.get(k) ?? { name: a.officerName, handled: 0, missed: 0, open: 0 };
      if (a.outcome) {
        row.handled++;
        if (a.outcome === "escalated" || a.outcome === "breached") row.missed++;
      } else row.open++;
      per.set(k, row);
    }
  }
  const officers = [...per.entries()]
    .map(([id, r]) => ({ id, ...r, breachRate: r.handled ? Math.round((r.missed / r.handled) * 1000) / 10 : 0 }))
    .sort((a, b) => b.breachRate - a.breachRate || b.handled - a.handled);

  // Average resolution time (submission -> first resolution), in working days
  const resolved = all.filter((g) => g.firstResolvedAt);
  const avgResolution = resolved.length
    ? Math.round((resolved.reduce((s, g) => s + workingDaysBetween(g.createdAt, g.firstResolvedAt!, cal), 0) / resolved.length) * 10) / 10
    : null;

  const recent = all.slice(0, 6).map((g) => ({
    id: g._id.toHexString(),
    number: g.number,
    subject: g.subject,
    category: g.category,
    level: g.level,
    status: g.status,
    breached: g.breached,
    nextDueAt: g.nextDueAt ? g.nextDueAt.toISOString() : null,
  }));

  return {
    now: t.toISOString(),
    totals: {
      all: all.length,
      open: open.length,
      overdue: open.filter((g) => g.nextDueAt && g.nextDueAt < t).length,
      breached: all.filter((g) => g.breached).length,
      escalated: all.filter((g) => g.level >= 2 || g.assignments.some((a) => a.outcome === "escalated")).length,
      resolvedOrClosed: all.filter((g) => g.status === "Resolved" || g.status === "Closed").length,
    },
    byLevelCategory,
    byCategoryAll,
    ageing,
    officers,
    recent,
    avgResolution,
    resolvedCount: resolved.length,
  };
}
