import { describe, expect, it } from "vitest";
import { activeDeadlineKind, activeDue, canOfficerMove, planCreate, planEscalation, planReopen, planResume } from "@/lib/sla";
import { DEFAULT_CONFIG, type Config, type GrievanceDoc } from "@/lib/types";
import { istTime as ist, makeCalendar } from "@/lib/workcal";
import { isSimilar } from "@/lib/similarity";

const cal = makeCalendar(["2026-12-25"]);
const endOf = (key: string) => ist(key, 23, 59, 59, 999);
const cfg = (v: Partial<Config["variants"]> = {}): Config => ({ ...DEFAULT_CONFIG, variants: { ...DEFAULT_CONFIG.variants, ...v } });

function fresh(at: Date, c = cfg(), amount: number | null = null) {
  const p = planCreate(at, amount, c, cal);
  return {
    status: "Submitted",
    level: p.level,
    ack: p.ack,
    resolve: p.resolve,
    acknowledgedAt: null,
    pausedAt: null,
    breached: false,
    slaUnit: p.unit,
    reopenCount: 0,
    resolvedAtLevel: null,
    autoCloseAt: null,
  } as unknown as GrievanceDoc;
}

describe("creation", () => {
  it("Level 1: acknowledge in 2 and resolve in 7 working days", () => {
    const g = fresh(ist("2026-12-07", 10));
    expect(g.level).toBe(1);
    expect(g.ack!.dueAt).toEqual(endOf("2026-12-09"));
    expect(g.resolve.dueAt).toEqual(endOf("2026-12-16"));
    expect(activeDue(g)).toEqual(endOf("2026-12-09"));
  });
  it("Variant A: over ₹25 lakh starts at Level 2 with 5 working days", () => {
    const g = fresh(ist("2026-12-07", 10), cfg({ A: true }), 30_00_000);
    expect(g.level).toBe(2);
    expect(g.ack).toBeNull();
    expect(g.resolve.dueAt).toEqual(endOf("2026-12-14"));
  });
  it("Variant A: exactly ₹25 lakh stays at Level 1", () => {
    expect(fresh(ist("2026-12-07", 10), cfg({ A: true }), 25_00_000).level).toBe(1);
  });
  it("Variant A off: amount is ignored", () => {
    expect(fresh(ist("2026-12-07", 10), cfg(), 99_00_00_000).level).toBe(1);
  });
});

describe("escalation rules", () => {
  const g = fresh(ist("2026-12-07", 10));
  it("nothing before or exactly at the deadline", () => {
    expect(planEscalation(g, ist("2026-12-09", 12), cfg(), cal)).toBeNull();
    expect(planEscalation(g, endOf("2026-12-09"), cfg(), cal)).toBeNull();
  });
  it("missed acknowledgement moves to Level 2 with a fresh 5-day deadline", () => {
    const p = planEscalation(g, ist("2026-12-10", 9), cfg(), cal);
    expect(p).toMatchObject({ kind: "escalate", fromLevel: 1, toLevel: 2, missed: "acknowledge" });
    // Thu 10 + 5: 11, 14, 15, 16, 17
    expect(p?.kind === "escalate" && p.due).toEqual(endOf("2026-12-17"));
  });
  it("acknowledged on time but not resolved: escalates on the 7-day deadline", () => {
    const acked = { ...g, status: "Under review", acknowledgedAt: ist("2026-12-08", 10) } as GrievanceDoc;
    expect(planEscalation(acked, ist("2026-12-10", 9), cfg(), cal)).toBeNull();
    expect(planEscalation(acked, ist("2026-12-17", 9), cfg(), cal)).toMatchObject({ kind: "escalate", missed: "resolve" });
  });
  it("never escalates while paused, resolved or closed", () => {
    const late = ist("2027-01-20", 9);
    for (const patch of [{ status: "Awaiting contractor", pausedAt: ist("2026-12-08", 9) }, { status: "Resolved" }, { status: "Closed" }]) {
      expect(planEscalation({ ...g, ...patch } as GrievanceDoc, late, cfg(), cal)).toBeNull();
    }
  });
  it("after Level 3 it is a breach", () => {
    const l3 = { ...g, level: 3, status: "Under review", resolve: { originalDueAt: endOf("2026-12-21"), dueAt: endOf("2026-12-21") } } as GrievanceDoc;
    expect(planEscalation(l3, ist("2026-12-22", 9), cfg(), cal)).toMatchObject({ kind: "breach", fromLevel: 3 });
    expect(planEscalation({ ...l3, breached: true }, ist("2026-12-30", 9), cfg(), cal)).toBeNull();
  });
});

describe("pause and resume", () => {
  it("shifts the current deadline and keeps the original", () => {
    const g = { ...fresh(ist("2026-12-07", 10)), status: "Awaiting contractor", acknowledgedAt: ist("2026-12-07", 12), pausedAt: ist("2026-12-08", 11) } as GrievanceDoc;
    const r = planResume(g, ist("2026-12-11", 15), cal)!;
    expect(r.amount).toBe(3);
    expect(r.resolve.originalDueAt).toEqual(endOf("2026-12-16"));
    expect(r.resolve.dueAt).toEqual(endOf("2026-12-19"));
  });
});

describe("reopen", () => {
  const resolved = (reopenCount: number) =>
    ({ ...fresh(ist("2026-12-07", 10)), status: "Resolved", level: 1, resolvedAtLevel: 1, reopenCount, resolvedAt: ist("2026-12-11", 10) }) as GrievanceDoc;
  const at = ist("2026-12-14", 10);
  it("goes back to the level that resolved it", () => {
    expect(planReopen(resolved(0), at, cfg(), cal)).toMatchObject({ level: 1, secondDisputeToL3: false });
  });
  it("is refused after the dispute window", () => {
    expect(planReopen(resolved(0), ist("2026-12-29", 10), cfg(), cal)).toHaveProperty("error");
  });
  it("Variant C: second dispute goes straight to Level 3 with 3 working days", () => {
    const p = planReopen(resolved(1), at, cfg({ C: true }), cal);
    expect(p).toMatchObject({ level: 3, secondDisputeToL3: true });
    expect("due" in p && p.due).toEqual(endOf("2026-12-17"));
  });
  it("Variant C: no third dispute", () => {
    expect(planReopen(resolved(2), at, cfg({ C: true }), cal)).toHaveProperty("error");
  });
  it("without Variant C repeated disputes are allowed", () => {
    expect(planReopen(resolved(2), at, cfg(), cal)).toMatchObject({ level: 1 });
  });
});

describe("duplicate subjects", () => {
  it("matches reworded subjects", () => {
    expect(isSimilar("RA Bill 14 payment pending for 60 days", "Payment of RA bill 14 pending 60 days")).toBe(true);
    expect(isSimilar("Running bill no. 7 unpaid", "Running bill no 7 not paid")).toBe(true);
    expect(isSimilar("RA bill 14 unpaid for 60 days", "Payment of RA bill 14 still unpaid")).toBe(true);
  });
  it("treats different bill numbers as different grievances", () => {
    expect(isSimilar("RA bill 14 unpaid", "RA bill 15 unpaid")).toBe(false);
  });
  it("does not match unrelated subjects", () => {
    expect(isSimilar("RA Bill 14 payment pending", "Land at Km 12 not handed over")).toBe(false);
  });
});

describe("SLA status transitions and deadline kind consistency", () => {
  it("enforces allowed officer state transitions", () => {
    expect(canOfficerMove("Submitted", "Acknowledged")).toBe(true);
    expect(canOfficerMove("Submitted", "Resolved")).toBe(false);
    expect(canOfficerMove("Acknowledged", "Under review")).toBe(true);
    expect(canOfficerMove("Acknowledged", "Resolved")).toBe(true);
    expect(canOfficerMove("Awaiting contractor", "Resolved")).toBe(false);
    expect(canOfficerMove("Closed", "Under review")).toBe(false);
  });

  it("matches activeDeadlineKind to whichever deadline expires first", () => {
    const g = fresh(ist("2026-12-07", 10));
    expect(activeDeadlineKind(g)).toBe("acknowledge");
    const resolveEarlier = {
      ...g,
      ack: { originalDueAt: endOf("2026-12-16"), dueAt: endOf("2026-12-16") },
      resolve: { originalDueAt: endOf("2026-12-09"), dueAt: endOf("2026-12-09") },
    } as GrievanceDoc;
    expect(activeDue(resolveEarlier)).toEqual(endOf("2026-12-09"));
    expect(activeDeadlineKind(resolveEarlier)).toBe("resolve");
  });
});
