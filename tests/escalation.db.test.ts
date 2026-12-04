/**
 * End-to-end escalation tests against a real MongoDB.
 * Uses MONGODB_TEST_URI if set, otherwise starts an in-memory MongoDB (mongodb-memory-server,
 * which downloads a mongod binary the first time). If neither is possible the suite is skipped.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { MongoMemoryReplSet } from "mongodb-memory-server";

let mem: MongoMemoryReplSet | null = null;
let uri = process.env.MONGODB_TEST_URI ?? "";
if (!uri) {
  try {
    const { MongoMemoryReplSet } = await import("mongodb-memory-server");
    mem = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    uri = mem.getUri();
  } catch (e) {
    console.warn("[escalation.db.test] MongoDB not available, skipping:", (e as Error).message);
  }
}

const db = await import("@/lib/db");
const { setClock, resetClockCache } = await import("@/lib/clock");
const { seedDemo } = await import("@/lib/seed");
const svc = await import("@/lib/grievances");
const { toSessionUser } = await import("@/lib/auth");
const { saveConfig, getConfig } = await import("@/lib/config");
const { istTime } = await import("@/lib/workcal");

async function user(email: string) {
  const { users } = await db.cols();
  return toSessionUser((await users.findOne({ email }))!);
}

async function raise(subject = "RA bill 14 unpaid for 60 days", amount: number | null = null) {
  const c = await user("abc@contractor.test");
  const { packages } = await db.cols();
  const pkg = (await packages.findOne({ code: "PKG-01" }))!;
  const r = await svc.createGrievance(c, { packageId: pkg._id.toHexString(), category: "Payment delay", subject, description: "Bill submitted, not paid.", amount, ignoreDuplicates: true });
  return new (await import("mongodb")).ObjectId(r.id);
}

describe.skipIf(!uri)("escalation (MongoDB)", () => {
  beforeAll(async () => {
    db.setMongoUriForTests(uri, "gp_test");
  });
  afterAll(async () => {
    await db.closeDb();
    await mem?.stop();
  });
  beforeEach(async () => {
    resetClockCache();
    await seedDemo({ reset: true });
    await setClock(istTime("2026-12-07", 10)); // Monday 10:00 IST
  });

  it("escalates L1 -> L2 -> L3 -> Breached as the test clock moves", async () => {
    const id = await raise();
    const { grievances } = await db.cols();
    let g = (await grievances.findOne({ _id: id }))!;
    expect(g.level).toBe(1);
    expect(g.currentOfficerName).toBe("Ravi Kumar");

    await setClock(istTime("2026-12-10", 9)); // ack deadline (end of Wed 9) passed
    expect(await svc.runSweep()).toMatchObject({ escalated: 1 });
    g = (await grievances.findOne({ _id: id }))!;
    expect(g.level).toBe(2);
    expect(g.currentOfficerName).toBe("Priya Nair");
    expect(g.assignments.map((a) => a.outcome)).toEqual(["escalated", null]);

    await setClock(istTime("2026-12-18", 9)); // L2: Thu 10 + 5 = Thu 17
    await svc.runSweep();
    g = (await grievances.findOne({ _id: id }))!;
    expect(g.level).toBe(3);
    expect(g.currentOfficerName).toBe("S. Raghavan");

    await setClock(istTime("2027-01-05", 9));
    expect(await svc.runSweep()).toMatchObject({ breached: 1 });
    g = (await grievances.findOne({ _id: id }))!;
    expect(g.breached).toBe(true);
    expect(g.nextDueAt).toBeNull();
    expect(await svc.runSweep()).toMatchObject({ escalated: 0, breached: 0 });
  });

  it("never escalates twice, even with several sweeps running at once", async () => {
    const id = await raise();
    await setClock(istTime("2026-12-10", 9));
    const results = await Promise.all(Array.from({ length: 8 }, () => svc.runSweep()));
    expect(results.reduce((s, r) => s + r.escalated, 0)).toBe(1);
    const { grievances, outbox, audit } = await db.cols();
    const g = (await grievances.findOne({ _id: id }))!;
    expect(g.level).toBe(2);
    expect(g.assignments).toHaveLength(2);
    expect(await audit.countDocuments({ grievanceId: id, action: "escalated_to_level_2", field: "level" })).toBe(1);
    // contractor + L1 + L2, email + in-app each
    expect(await outbox.countDocuments({ grievanceId: id, event: "escalated" })).toBe(6);
  });

  it("does not escalate while awaiting the contractor, and shifts the deadline on reply", async () => {
    const id = await raise();
    const pe1 = await user("pe1@portal.test");
    const abc = await user("abc@contractor.test");
    await svc.performAction(pe1, id, { action: "acknowledge" });
    await svc.performAction(pe1, id, { action: "start_review" });
    await setClock(istTime("2026-12-08", 11));
    await svc.performAction(pe1, id, { action: "request_info", body: "Send measurement book pages" });
    await setClock(istTime("2026-12-28", 10)); // long after the 7-day deadline
    expect(await svc.runSweep()).toMatchObject({ escalated: 0 });
    const g = await svc.performAction(abc, id, { action: "contractor_reply", body: "Attached" });
    expect(g.status).toBe("Under review");
    expect(g.resolve.originalDueAt).toEqual(istTime("2026-12-16", 23, 59, 59, 999));
    // paused 9..28 Dec: 9,10,11,14,15,16,17,18,19,21,22,23,24,28 = 14 working days
    expect(g.pauses[0].amount).toBe(14);
    expect(g.resolve.dueAt.getTime()).toBeGreaterThan(g.resolve.originalDueAt.getTime());
    expect(g.level).toBe(1);
  });

  it("routing changes only affect new grievances", async () => {
    const id = await raise();
    const { routing, users, grievances, packages } = await db.cols();
    const ape = (await users.findOne({ email: "ape@portal.test" }))!;
    const pkg = (await packages.findOne({ code: "PKG-01" }))!;
    await routing.updateOne({ packageId: pkg._id, category: "Payment delay" }, { $set: { level1: ape._id } });
    const id2 = await raise("Different bill 99 pending");
    expect((await grievances.findOne({ _id: id }))!.currentOfficerName).toBe("Ravi Kumar");
    expect((await grievances.findOne({ _id: id2 }))!.currentOfficerName).toBe("Arjun Mehta");
  });

  it("Variant D: grievance arriving while the officer is on leave goes to the alternate", async () => {
    const cfg = await getConfig();
    await saveConfig({ ...cfg, variants: { ...cfg.variants, D: true } });
    const { users, leaves, grievances } = await db.cols();
    const pe1 = (await users.findOne({ email: "pe1@portal.test" }))!;
    const ape = (await users.findOne({ email: "ape@portal.test" }))!;
    await leaves.insertOne({ _id: new (await import("mongodb")).ObjectId(), officerId: pe1._id, from: "2026-12-07", to: "2026-12-09", alternateId: ape._id });
    const g = (await grievances.findOne({ _id: await raise() }))!;
    expect(g.currentOfficerName).toBe("Arjun Mehta");
    expect(g.assignments[0].onBehalfOf?.officerName).toBe("Ravi Kumar");
  });

  it("internal notes never reach the contractor", async () => {
    const id = await raise();
    const pe1 = await user("pe1@portal.test");
    const abc = await user("abc@contractor.test");
    await svc.performAction(pe1, id, { action: "internal_note", body: "SECRET: bill has a deduction issue" }, [
      { name: "memo.txt", type: "text/plain", size: 6, bytes: new TextEncoder().encode("secret") },
    ]);
    const g = await svc.loadVisible(abc, id);
    const msgs = await svc.listMessages(abc, g);
    const files = await svc.listAttachments(abc, g);
    const hist = await svc.listHistory(abc, g);
    expect(JSON.stringify([msgs, files, hist])).not.toContain("SECRET");
    expect(files).toHaveLength(0);
    const officerView = await svc.listMessages(pe1, g);
    expect(officerView.some((m) => m.internal)).toBe(true);
    const { outbox } = await db.cols();
    expect(await outbox.countDocuments({ userId: abc._id, event: "internal_note" })).toBe(0);
  });

  it("auto-closes a resolved grievance after 10 working days", async () => {
    const id = await raise();
    const pe1 = await user("pe1@portal.test");
    await svc.performAction(pe1, id, { action: "acknowledge" });
    await svc.performAction(pe1, id, { action: "resolve", body: "Bill released on 7 Dec" });
    // Mon 7 + 10 working days: 8,9,10,11,14,15,16,17,18,19 (3rd Saturday) -> end of Sat 19
    await setClock(istTime("2026-12-19", 23));
    expect(await svc.runSweep()).toMatchObject({ closed: 0 });
    await setClock(istTime("2026-12-20", 9));
    expect(await svc.runSweep()).toMatchObject({ closed: 1 });
    const { grievances } = await db.cols();
    expect((await grievances.findOne({ _id: id }))!.status).toBe("Closed");
  });

  it("flags a duplicate within 30 days", async () => {
    await raise("RA bill 14 unpaid for 60 days");
    const abc = await user("abc@contractor.test");
    const { packages } = await db.cols();
    const pkg = (await packages.findOne({ code: "PKG-01" }))!;
    const d = await svc.findDuplicates(abc, { packageId: pkg._id, category: "Payment delay", subject: "Payment of RA bill 14 still unpaid" });
    expect(d).toHaveLength(1);
  });

  it("isolates contractor data by company", async () => {
    const id = await raise("ABC private billing dispute");
    const xyz = await user("xyz@contractor.test");
    await expect(svc.loadVisible(xyz, id)).rejects.toThrow(/not found/i);
    await expect(svc.performAction(xyz, id, { action: "comment", body: "Snooping" })).rejects.toThrow(/not found/i);
  });

  it("handles reopen, Variant C second dispute to Level 3, acceptance and notifications", async () => {
    const cfg = await getConfig();
    await saveConfig({ ...cfg, variants: { ...cfg.variants, C: true } });
    const id = await raise();
    const pe1 = await user("pe1@portal.test");
    const ce = await user("ce@portal.test");
    const abc = await user("abc@contractor.test");

    await svc.performAction(pe1, id, { action: "acknowledge" });
    await svc.performAction(pe1, id, { action: "resolve", body: "First reply" });
    await svc.performAction(abc, id, { action: "dispute", body: "Not solved" });
    await svc.performAction(pe1, id, { action: "resolve", body: "Second reply" });
    const g2 = await svc.performAction(abc, id, { action: "dispute", body: "Still unresolved" });
    expect(g2.level).toBe(3);
    expect(g2.reopenCount).toBe(2);

    await svc.performAction(ce, id, { action: "resolve", body: "Final L3 resolution" });
    const closed = await svc.performAction(abc, id, { action: "accept", body: "Satisfied", rating: 5 });
    expect(closed.status).toBe("Closed");
    expect(closed.rating).toBe(5);

    const { outbox, audit } = await db.cols();
    expect(await outbox.countDocuments({ grievanceId: id, event: "resolved" })).toBeGreaterThanOrEqual(4);
    expect(await audit.countDocuments({ grievanceId: id, action: "reopened_second_dispute_to_level3" })).toBeGreaterThanOrEqual(1);
  });
});
