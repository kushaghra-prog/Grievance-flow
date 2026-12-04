/**
 * Pure SLA rules: given a grievance, the time, config and calendar, decide what should happen.
 * No database access here, so every rule is unit-testable.
 */
import type { Config, Deadline, GrievanceDoc, Level, Status } from "./types";
import { computeDue, extendDue, pausedAmount, type Calendar, type Unit } from "./workcal";

export const CLOCK_STOPPED: Status[] = ["Awaiting contractor", "Resolved", "Closed"];

export function slaDaysForLevel(level: Level, cfg: Config): number {
  return level === 1 ? cfg.sla.l1Resolve : level === 2 ? cfg.sla.l2 : cfg.sla.l3;
}

export function unitFor(cfg: Config): Unit {
  return cfg.variants.B ? "hours" : "days";
}

const dl = (due: Date): Deadline => ({ originalDueAt: due, dueAt: due });

/** Starting level and deadlines for a new grievance. */
export function planCreate(now: Date, amount: number | null, cfg: Config, cal: Calendar) {
  const unit = unitFor(cfg);
  if (cfg.variants.A && amount != null && amount > cfg.amountThreshold) {
    return { level: 2 as Level, unit, ack: null, resolve: dl(computeDue(now, cfg.sla.l2, unit, cal)) };
  }
  return {
    level: 1 as Level,
    unit,
    ack: dl(computeDue(now, cfg.sla.l1Ack, unit, cal)),
    resolve: dl(computeDue(now, cfg.sla.l1Resolve, unit, cal)),
  };
}

type SlaView = Pick<
  GrievanceDoc,
  "status" | "level" | "ack" | "resolve" | "acknowledgedAt" | "pausedAt" | "breached"
>;

/** The deadline currently running, or null if the clock is stopped. */
export function activeDue(g: SlaView): Date | null {
  if (g.breached || g.pausedAt || CLOCK_STOPPED.includes(g.status)) return null;
  if (g.level === 1 && !g.acknowledgedAt && g.ack) {
    return g.ack.dueAt < g.resolve.dueAt ? g.ack.dueAt : g.resolve.dueAt;
  }
  return g.resolve.dueAt;
}

export function activeDeadlineKind(g: SlaView): "acknowledge" | "resolve" | null {
  if (!activeDue(g)) return null;
  if (g.level === 1 && !g.acknowledgedAt && g.ack) {
    return g.ack.dueAt <= g.resolve.dueAt ? "acknowledge" : "resolve";
  }
  return "resolve";
}

export type EscalationPlan =
  | { kind: "escalate"; fromLevel: Level; toLevel: Level; due: Date; missed: "acknowledge" | "resolve" }
  | { kind: "breach"; fromLevel: Level; missed: "acknowledge" | "resolve" };

/** A deadline "passes" once now is strictly after it. */
export function planEscalation(
  g: SlaView & Pick<GrievanceDoc, "slaUnit">,
  now: Date,
  cfg: Config,
  cal: Calendar,
): EscalationPlan | null {
  const due = activeDue(g);
  if (!due || now <= due) return null;
  const missed = activeDeadlineKind(g)!;
  if (g.level < 3) {
    const toLevel = (g.level + 1) as Level;
    return { kind: "escalate", fromLevel: g.level, toLevel, missed, due: computeDue(now, slaDaysForLevel(toLevel, cfg), g.slaUnit, cal) };
  }
  return { kind: "breach", fromLevel: g.level, missed };
}

/** Contractor answered: move deadlines forward by the paused working time. */
export function planResume(
  g: Pick<GrievanceDoc, "pausedAt" | "ack" | "resolve" | "slaUnit">,
  now: Date,
  cal: Calendar,
) {
  if (!g.pausedAt) return null;
  const amount = pausedAmount(g.pausedAt, now, g.slaUnit, cal);
  return {
    amount,
    ack: g.ack ? { ...g.ack, dueAt: extendDue(g.ack.dueAt, amount, g.slaUnit, cal) } : null,
    resolve: { ...g.resolve, dueAt: extendDue(g.resolve.dueAt, amount, g.slaUnit, cal) },
  };
}

/** Auto-close / dispute window for a resolved grievance (always working days). */
export function closeWindowEnd(resolvedAt: Date, cfg: Config, cal: Calendar): Date {
  return computeDue(resolvedAt, cfg.autoCloseDays, "days", cal);
}

export type ReopenPlan = { level: Level; due: Date; secondDisputeToL3: boolean };

/**
 * Contractor disputes a resolution.
 * Default: back to the level that resolved it, with that level's full SLA.
 * Variant C: only one normal reopen; the second dispute goes straight to Level 3 with a
 * 3-working-day deadline; no further disputes after that.
 */
export function planReopen(
  g: Pick<GrievanceDoc, "status" | "reopenCount" | "resolvedAtLevel" | "level" | "resolvedAt" | "slaUnit">,
  now: Date,
  cfg: Config,
  cal: Calendar,
): ReopenPlan | { error: string } {
  if (g.status !== "Resolved") return { error: "Only a resolved grievance can be disputed" };
  if (g.resolvedAt && now > computeDue(g.resolvedAt, cfg.reopenWindowDays, "days", cal)) {
    return { error: `The ${cfg.reopenWindowDays}-working-day dispute window has ended` };
  }
  const level = (g.resolvedAtLevel ?? g.level) as Level;
  if (cfg.variants.C) {
    if (g.reopenCount >= 2) return { error: "This grievance has already been disputed twice and cannot be reopened again" };
    if (g.reopenCount === 1) {
      return { level: 3, due: computeDue(now, cfg.sla.reopenL3, g.slaUnit, cal), secondDisputeToL3: true };
    }
  }
  return { level, due: computeDue(now, slaDaysForLevel(level, cfg), g.slaUnit, cal), secondDisputeToL3: false };
}

/** Allowed officer status moves (contractor moves are handled by dedicated actions). */
export const OFFICER_TRANSITIONS: Partial<Record<Status, Status[]>> = {
  Submitted: ["Acknowledged"],
  Acknowledged: ["Under review", "Awaiting contractor", "Resolved"],
  "Under review": ["Awaiting contractor", "Resolved"],
  Reopened: ["Under review", "Awaiting contractor", "Resolved"],
};

export function canOfficerMove(from: Status, to: Status): boolean {
  return OFFICER_TRANSITIONS[from]?.includes(to) ?? false;
}
