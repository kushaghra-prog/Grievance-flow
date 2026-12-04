import { beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";
import { SignJWT } from "jose";
import type { GrievanceDoc, SessionUser, UserDoc } from "@/lib/types";

let activeToken: string | undefined;
const mockCols = vi.fn();
const mockWriteAudit = vi.fn();
const mockNow = vi.fn(async () => new Date("2026-12-07T04:30:00Z"));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "gp_session" && activeToken ? { value: activeToken } : undefined),
    set: vi.fn(),
    delete: vi.fn(),
  }),
}));

vi.mock("@/lib/db", () => ({
  cols: () => mockCols(),
}));

vi.mock("@/lib/audit", () => ({
  writeAudit: (...args: unknown[]) => mockWriteAudit(...args),
}));

vi.mock("@/lib/clock", async () => {
  const actual = await vi.importActual<typeof import("@/lib/clock")>("@/lib/clock");
  return {
    ...actual,
    now: () => mockNow(),
  };
});

async function makeToken(userId: ObjectId, role: string) {
  const secret = new TextEncoder().encode(process.env.AUTH_SECRET || "dev-only-secret-change-me");
  return new SignJWT({ role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId.toHexString())
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(secret);
}

const contractorAbc: SessionUser = {
  id: "640000000000000000000001",
  _id: new ObjectId("640000000000000000000001"),
  name: "Anil Sharma",
  email: "abc@contractor.test",
  role: "contractor",
  company: "ABC Infra Pvt Ltd",
  designation: null,
};

const contractorXyz: SessionUser = {
  id: "640000000000000000000002",
  _id: new ObjectId("640000000000000000000002"),
  name: "Deepak Verma",
  email: "xyz@contractor.test",
  role: "contractor",
  company: "XYZ Constructions Ltd",
  designation: null,
};

const officerPe1: SessionUser = {
  id: "640000000000000000000003",
  _id: new ObjectId("640000000000000000000003"),
  name: "Ravi Kumar",
  email: "pe1@portal.test",
  role: "officer",
  company: null,
  designation: "Package Engineer",
};

const adminUser: SessionUser = {
  id: "640000000000000000000004",
  _id: new ObjectId("640000000000000000000004"),
  name: "Portal Admin",
  email: "admin@portal.test",
  role: "admin",
  company: null,
  designation: "Administrator",
};

function toUserDoc(u: SessionUser, active = true): UserDoc {
  return {
    _id: u._id,
    email: u.email,
    name: u.name,
    role: u.role,
    company: u.company,
    designation: u.designation,
    alternateId: null,
    passwordHash: "hash",
    active,
    createdAt: new Date("2026-12-01T00:00:00Z"),
  };
}

function makeGrievance(overrides: Partial<GrievanceDoc> = {}): GrievanceDoc {
  const id = new ObjectId("650000000000000000000010");
  const pkgId = new ObjectId("650000000000000000000020");
  const due = new Date("2026-12-16T18:29:59.999Z");
  return {
    _id: id,
    number: "GRV-2026-00001",
    contractorId: contractorAbc._id,
    contractorName: contractorAbc.name,
    company: "ABC Infra Pvt Ltd",
    packageId: pkgId,
    packageCode: "PKG-01",
    packageName: "NH-48 Km 0–42",
    category: "Payment delay",
    subject: "RA bill 14 pending",
    description: "Pending over 60 days",
    amount: 10_00_000,
    reference: "RA-14",
    status: "Acknowledged",
    level: 1,
    routed: [{ level: 1, officerId: officerPe1._id, officerName: officerPe1.name }],
    currentOfficerId: officerPe1._id,
    currentOfficerName: officerPe1.name,
    assignments: [{ level: 1, officerId: officerPe1._id, officerName: officerPe1.name, assignedAt: new Date("2026-12-07T04:30:00Z"), dueAt: due }],
    slaUnit: "days",
    ack: { originalDueAt: due, dueAt: due },
    resolve: { originalDueAt: due, dueAt: due },
    nextDueAt: due,
    pausedAt: null,
    pauses: [],
    acknowledgedAt: new Date("2026-12-07T05:00:00Z"),
    breached: false,
    breachedAt: null,
    resolvedAt: null,
    firstResolvedAt: null,
    resolvedAtLevel: null,
    autoCloseAt: null,
    closedAt: null,
    autoClosed: false,
    reopenCount: 0,
    rating: null,
    ratingComment: null,
    linkedGrievanceIds: [],
    createdAt: new Date("2026-12-07T04:30:00Z"),
    updatedAt: new Date("2026-12-07T05:00:00Z"),
    version: 2,
    ...overrides,
  };
}

describe("RBAC, visibility, and upload validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    activeToken = undefined;
  });

  it("isolates contractor visibility by company and restricts officer actions", async () => {
    const { visibilityFilter, isCurrentOfficer } = await import("@/lib/grievances");
    expect(visibilityFilter(adminUser)).toEqual({});
    expect(visibilityFilter(contractorAbc)).toEqual({ company: "ABC Infra Pvt Ltd" });
    expect(visibilityFilter(contractorXyz)).toEqual({ company: "XYZ Constructions Ltd" });
    expect(visibilityFilter(officerPe1)).toEqual({ "assignments.officerId": officerPe1._id });

    const g = makeGrievance();
    expect(isCurrentOfficer(officerPe1, g)).toBe(true);
    expect(isCurrentOfficer(contractorAbc, g)).toBe(false);
    expect(isCurrentOfficer(adminUser, g)).toBe(true);
  });

  it("rejects combined attachment uploads exceeding 4 MB and sanitizes filenames", async () => {
    const { filesFromForm, MAX_FILE_BYTES } = await import("@/lib/grievances");
    const fd = new FormData();
    const threeMb = new File([new Uint8Array(3 * 1024 * 1024)], "part1.pdf", { type: "application/pdf" });
    const twoMb = new File([new Uint8Array(2 * 1024 * 1024)], "part2.pdf", { type: "application/pdf" });
    fd.append("files", threeMb);
    fd.append("files", twoMb);
    await expect(filesFromForm(fd)).rejects.toThrow(/Total attachments size exceeds 4 MB/);

    const okFd = new FormData();
    const safeFile = new File([new Uint8Array(100)], "../../evil\r\nname.txt", { type: "text/plain" });
    okFd.append("files", safeFile);
    const parsed = await filesFromForm(okFd);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].name).toBe("evil__name.txt");
    expect(MAX_FILE_BYTES).toBe(4 * 1024 * 1024);
  });

  it("filters internal notes out of contractor queries and Excel register exports", async () => {
    const { listMessages, listAttachments, listHistory } = await import("@/lib/grievances");
    const { registerWorkbook, ackLetterPdf } = await import("@/lib/exporters");
    const g = makeGrievance();
    const msgFind = vi.fn(() => ({
      sort: () => ({
        toArray: async () => [
          { _id: new ObjectId(), grievanceId: g._id, internal: false, body: "Public reply" },
          { _id: new ObjectId(), grievanceId: g._id, internal: true, body: "SECRET INTERNAL NOTE" },
        ],
      }),
    }));
    const attFind = vi.fn(() => ({
      sort: () => ({
        toArray: async () => [
          { _id: new ObjectId(), grievanceId: g._id, internal: false, filename: "public.pdf" },
          { _id: new ObjectId(), grievanceId: g._id, internal: true, filename: "secret.pdf" },
        ],
      }),
    }));
    const auditFind = vi.fn(() => ({
      sort: () => ({
        toArray: async () => [
          { _id: new ObjectId(), grievanceId: g._id, internal: false, action: "created" },
          { _id: new ObjectId(), grievanceId: g._id, internal: true, action: "internal_note" },
        ],
      }),
    }));
    const grvFind = vi.fn(() => ({
      sort: () => ({
        toArray: async () => [g],
      }),
    }));
    const msgAgg = vi.fn(() => ({ toArray: async () => [] }));
    mockCols.mockResolvedValue({
      messages: { find: msgFind, aggregate: msgAgg },
      attachments: { find: attFind },
      audit: { find: auditFind },
      grievances: { find: grvFind },
    });

    const cMsgs = await listMessages(contractorAbc, g);
    expect(msgFind).toHaveBeenCalledWith({ grievanceId: g._id, internal: false });
    expect(cMsgs.every((m: { internal: boolean }) => !m.internal)).toBe(true);

    const cAtts = await listAttachments(contractorAbc, g);
    expect(attFind).toHaveBeenCalledWith({ grievanceId: g._id, internal: false }, { projection: { data: 0 } });
    expect(cAtts).toHaveLength(1);

    const cHist = await listHistory(contractorAbc, g);
    expect(auditFind).toHaveBeenCalledWith({ grievanceId: g._id, internal: false });
    expect(cHist).toHaveLength(1);

    const xlsxBuf = await registerWorkbook(contractorAbc);
    expect(msgAgg).not.toHaveBeenCalled();
    expect(xlsxBuf.byteLength).toBeGreaterThan(0);

    const pdfBytes = await ackLetterPdf(g);
    expect(pdfBytes.byteLength).toBeGreaterThan(100);
  });
});

describe("API route authorization & security controls", () => {
  const userMap = new Map<string, UserDoc>([
    [contractorAbc.id, toUserDoc(contractorAbc)],
    [contractorXyz.id, toUserDoc(contractorXyz)],
    [officerPe1.id, toUserDoc(officerPe1)],
    [adminUser.id, toUserDoc(adminUser)],
  ]);

  beforeEach(() => {
    vi.clearAllMocks();
    activeToken = undefined;
    process.env.CRON_SECRET = "super-secret-cron-token";
  });

  it("blocks unauthenticated, forged, deactivated, and non-admin requests to admin endpoints", async () => {
    const usersRoute = await import("@/app/api/admin/users/route");
    const auditRoute = await import("@/app/api/admin/audit/route");
    const settingsRoute = await import("@/app/api/admin/settings/route");
    const pkgRoute = await import("@/app/api/admin/packages/route");

    mockCols.mockResolvedValue({
      users: { findOne: vi.fn(async ({ _id }: { _id: ObjectId }) => userMap.get(_id.toHexString()) ?? null) },
    });

    // Unauthenticated
    expect((await usersRoute.GET(new Request("http://localhost/api/admin/users"), {})).status).toBe(401);
    expect((await auditRoute.GET(new Request("http://localhost/api/admin/audit"), {})).status).toBe(401);
    expect((await settingsRoute.GET(new Request("http://localhost/api/admin/settings"), {})).status).toBe(401);

    // Forged token
    activeToken = "forged.jwt.token";
    expect((await usersRoute.GET(new Request("http://localhost/api/admin/users"), {})).status).toBe(401);

    // Deactivated user token
    activeToken = await makeToken(adminUser._id, "admin");
    mockCols.mockResolvedValue({
      users: { findOne: vi.fn(async () => toUserDoc(adminUser, false)) },
    });
    expect((await usersRoute.GET(new Request("http://localhost/api/admin/users"), {})).status).toBe(401);

    // Contractor role -> 403
    mockCols.mockResolvedValue({
      users: { findOne: vi.fn(async ({ _id }: { _id: ObjectId }) => userMap.get(_id.toHexString()) ?? null) },
    });
    activeToken = await makeToken(contractorAbc._id, "contractor");
    expect((await usersRoute.GET(new Request("http://localhost/api/admin/users"), {})).status).toBe(403);
    expect((await auditRoute.GET(new Request("http://localhost/api/admin/audit"), {})).status).toBe(403);
    expect((await pkgRoute.POST(new Request("http://localhost/api/admin/packages", { method: "POST", body: "{}" }), {})).status).toBe(403);

    // Officer role -> 403
    activeToken = await makeToken(officerPe1._id, "officer");
    expect((await auditRoute.GET(new Request("http://localhost/api/admin/audit"), {})).status).toBe(403);
    expect((await settingsRoute.PUT(new Request("http://localhost/api/admin/settings", { method: "PUT", body: "{}" }), {})).status).toBe(403);
  });

  it("prevents audit log mutation (no POST/PUT/PATCH/DELETE handlers exported)", async () => {
    const auditRoute = (await import("@/app/api/admin/audit/route")) as Record<string, unknown>;
    expect(typeof auditRoute.GET).toBe("function");
    expect(auditRoute.POST).toBeUndefined();
    expect(auditRoute.PUT).toBeUndefined();
    expect(auditRoute.PATCH).toBeUndefined();
    expect(auditRoute.DELETE).toBeUndefined();
  });

  it("protects /api/cron/escalate with CRON_SECRET or admin session", async () => {
    const cronRoute = await import("@/app/api/cron/escalate/route");
    activeToken = undefined;

    const unauth = await cronRoute.POST(new Request("http://localhost/api/cron/escalate", { method: "POST" }), {});
    expect(unauth.status).toBe(401);

    const wrongSecret = await cronRoute.POST(
      new Request("http://localhost/api/cron/escalate", {
        method: "POST",
        headers: { authorization: "Bearer wrong-token" },
      }),
      {},
    );
    expect(wrongSecret.status).toBe(401);

    mockCols.mockResolvedValue({
      settings: { findOne: async () => null },
      holidays: { find: () => ({ toArray: async () => [] }) },
      grievances: {
        find: () => ({
          sort: () => ({ limit: () => ({ toArray: async () => [] }) }),
          limit: () => ({ toArray: async () => [] }),
        }),
      },
    });
    const okSecret = await cronRoute.POST(
      new Request("http://localhost/api/cron/escalate", {
        method: "POST",
        headers: { authorization: "Bearer super-secret-cron-token" },
      }),
      {},
    );
    expect(okSecret.status).toBe(200);
  });

  it("returns 404 when a contractor requests an internal attachment and sets sandbox CSP headers for public downloads", async () => {
    const attRoute = await import("@/app/api/attachments/[id]/route");
    const attId = new ObjectId("650000000000000000000099");
    const g = makeGrievance();

    activeToken = await makeToken(contractorAbc._id, "contractor");
    mockCols.mockResolvedValue({
      users: { findOne: vi.fn(async () => toUserDoc(contractorAbc)) },
      attachments: {
        findOne: vi.fn(async (filter: { internal?: boolean }) => {
          if (filter.internal === false) return null;
          return { _id: attId, grievanceId: g._id, internal: true, filename: "secret.txt", contentType: "text/plain", data: { buffer: Buffer.from("secret") } };
        }),
      },
      grievances: { findOne: vi.fn(async () => g) },
    });

    const blocked = await attRoute.GET(new Request(`http://localhost/api/attachments/${attId.toHexString()}`), {
      params: Promise.resolve({ id: attId.toHexString() }),
    });
    expect(blocked.status).toBe(404);

    mockCols.mockResolvedValue({
      users: { findOne: vi.fn(async () => toUserDoc(contractorAbc)) },
      attachments: {
        findOne: vi.fn(async () => ({
          _id: attId,
          grievanceId: g._id,
          internal: false,
          filename: "report.html",
          contentType: "text/html",
          data: { buffer: Buffer.from("<h1>hi</h1>") },
        })),
      },
      grievances: { findOne: vi.fn(async () => g) },
    });

    const allowed = await attRoute.GET(new Request(`http://localhost/api/attachments/${attId.toHexString()}`), {
      params: Promise.resolve({ id: attId.toHexString() }),
    });
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
    expect(allowed.headers.get("x-content-type-options")).toBe("nosniff");
    expect(allowed.headers.get("content-disposition")).toContain("attachment;");
  });

  it("handles empty package PATCH payloads safely and rejects invalid admin inputs", async () => {
    const pkgPatch = await import("@/app/api/admin/packages/[id]/route");
    const leavesRoute = await import("@/app/api/admin/leaves/route");
    const usersRoute = await import("@/app/api/admin/users/route");

    activeToken = await makeToken(adminUser._id, "admin");
    const pkgId = new ObjectId("650000000000000000000020");
    const updateOne = vi.fn();
    mockCols.mockResolvedValue({
      packages: {
        findOne: vi.fn(async () => ({ _id: pkgId, code: "PKG-01", name: "Road", company: "ABC", active: true })),
        updateOne,
      },
      users: {
        findOne: vi.fn(async ({ _id, email }: { _id?: ObjectId; email?: string }) => {
          if (email) return null;
          return _id ? userMap.get(_id.toHexString()) ?? null : null;
        }),
        countDocuments: vi.fn(async () => 1), // only 1 of 2 users valid
      },
    });

    const emptyPatchRes = await pkgPatch.PATCH(new Request("http://localhost/api/admin/packages/1", { method: "PATCH", body: "{}" }), {
      params: Promise.resolve({ id: pkgId.toHexString() }),
    });
    expect(emptyPatchRes.status).toBe(200);
    expect(updateOne).not.toHaveBeenCalled();

    const badLeaveRes = await leavesRoute.POST(
      new Request("http://localhost/api/admin/leaves", {
        method: "POST",
        body: JSON.stringify({
          officerId: contractorAbc.id,
          alternateId: officerPe1.id,
          from: "2026-12-07",
          to: "2026-12-09",
        }),
      }),
      {},
    );
    expect(badLeaveRes.status).toBe(400);

    const badEmailRes = await usersRoute.POST(
      new Request("http://localhost/api/admin/users", {
        method: "POST",
        body: JSON.stringify({
          name: "Bad User",
          email: "not-an-email",
          password: "password123",
          role: "officer",
        }),
      }),
      {},
    );
    expect(badEmailRes.status).toBe(400);
  });

  it("emits 'resolved' outbox notifications for contractor and officer on resolve", async () => {
    const { performAction } = await import("@/lib/grievances");
    const g = makeGrievance({ status: "Under review" });
    const insertedOutbox: Array<{ event: string; channel: string; userId: ObjectId }> = [];

    mockCols.mockResolvedValue({
      grievances: {
        findOne: vi.fn(async () => g),
        updateOne: vi.fn(async () => ({ matchedCount: 1 })),
      },
      settings: { findOne: vi.fn(async () => null) },
      holidays: { find: () => ({ toArray: async () => [] }) },
      messages: { insertOne: vi.fn(async () => ({})) },
      users: {
        find: () => ({
          toArray: async () => [
            { _id: contractorAbc._id, email: contractorAbc.email },
            { _id: officerPe1._id, email: officerPe1.email },
          ],
        }),
      },
      outbox: {
        insertMany: vi.fn(async (docs: Array<{ event: string; channel: string; userId: ObjectId }>) => {
          insertedOutbox.push(...docs);
        }),
      },
    });

    const updated = await performAction(officerPe1, g._id, { action: "resolve", body: "Payment cleared" });
    expect(updated.status).toBe("Resolved");
    const resolvedRows = insertedOutbox.filter((d) => d.event === "resolved");
    expect(resolvedRows).toHaveLength(4);
    expect(resolvedRows.map((d) => d.channel).sort()).toEqual(["email", "email", "in_app", "in_app"]);
  });
});
