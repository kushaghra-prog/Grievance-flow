import { ObjectId } from "mongodb";
import { cols } from "./db";
import { hashPassword } from "./auth";
import { CATEGORIES, DEFAULT_CONFIG, type UserDoc } from "./types";

export const DEMO_PASSWORD = "demo1234";

/** Loads demo users, packages, routing and holidays. Only runs on an empty database unless reset=true. */
export async function seedDemo({ reset = false } = {}) {
  const c = await cols();
  if (reset) {
    for (const name of ["users", "packages", "routing", "holidays", "leaves", "grievances", "messages", "attachments", "outbox", "audit", "settings", "counters"]) {
      await c.db.collection(name).deleteMany({});
    }
  } else if ((await c.users.countDocuments()) > 0) {
    return { seeded: false, reason: "Database already has users" };
  }

  const pw = await hashPassword(DEMO_PASSWORD);
  const at = new Date();
  const mk = (email: string, name: string, role: UserDoc["role"], extra: Partial<UserDoc> = {}): UserDoc => ({
    _id: new ObjectId(), email, name, role, passwordHash: pw, active: true, createdAt: at,
    company: null, designation: null, alternateId: null, ...extra,
  });

  const admin = mk("admin@portal.test", "Portal Admin", "admin", { designation: "Administrator" });
  const ce = mk("ce@portal.test", "S. Raghavan", "officer", { designation: "Chief Engineer (Head Office)" });
  const se = mk("se@portal.test", "Meera Joshi", "officer", { designation: "Superintending Engineer (alternate CE)" });
  const pd = mk("pd@portal.test", "Priya Nair", "officer", { designation: "Project Director" });
  const dpd = mk("dpd@portal.test", "Vikram Singh", "officer", { designation: "Deputy Project Director (alternate PD)" });
  const pe1 = mk("pe1@portal.test", "Ravi Kumar", "officer", { designation: "Package Engineer, PKG-01" });
  const pe2 = mk("pe2@portal.test", "Sneha Iyer", "officer", { designation: "Package Engineer, PKG-02" });
  const ape = mk("ape@portal.test", "Arjun Mehta", "officer", { designation: "Assistant Package Engineer (alternate)" });
  pe1.alternateId = ape._id;
  pe2.alternateId = ape._id;
  pd.alternateId = dpd._id;
  ce.alternateId = se._id;
  const abc = mk("abc@contractor.test", "Anil Sharma (ABC Infra)", "contractor", { company: "ABC Infra Pvt Ltd" });
  const abc2 = mk("abc2@contractor.test", "Kavita Rao (ABC Infra)", "contractor", { company: "ABC Infra Pvt Ltd" });
  const xyz = mk("xyz@contractor.test", "Deepak Verma (XYZ Constructions)", "contractor", { company: "XYZ Constructions Ltd" });
  await c.users.insertMany([admin, ce, se, pd, dpd, pe1, pe2, ape, abc, abc2, xyz]);

  const p1 = { _id: new ObjectId(), code: "PKG-01", name: "NH-48 Km 0–42 four-laning", company: "ABC Infra Pvt Ltd", active: true };
  const p2 = { _id: new ObjectId(), code: "PKG-02", name: "NH-48 Km 42–88 four-laning", company: "XYZ Constructions Ltd", active: true };
  await c.packages.insertMany([p1, p2]);

  const routes = [];
  for (const [pkg, pe] of [[p1, pe1], [p2, pe2]] as const) {
    for (const category of CATEGORIES) {
      routes.push({ _id: new ObjectId(), packageId: pkg._id, category, level1: pe._id, level2: pd._id, level3: ce._id, updatedAt: at });
    }
  }
  await c.routing.insertMany(routes);

  const holidays: [string, string][] = [];
  for (const y of [2026, 2027]) {
    holidays.push([`${y}-01-26`, "Republic Day"], [`${y}-08-15`, "Independence Day"], [`${y}-10-02`, "Gandhi Jayanti"], [`${y}-12-25`, "Christmas"]);
  }
  // Festival holidays change every year: add them from the Admin > Holidays screen.
  await c.holidays.insertMany(holidays.map(([date, name]) => ({ _id: new ObjectId(), date, name })));

  await c.settings.updateOne({ _id: "config" }, { $set: { ...DEFAULT_CONFIG } }, { upsert: true });
  return { seeded: true, users: 11, password: DEMO_PASSWORD };
}
