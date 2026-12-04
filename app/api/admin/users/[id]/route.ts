import { ObjectId } from "mongodb";
import { hashPassword, requireUser } from "@/lib/auth";
import { cols } from "@/lib/db";
import { badRequest, notFound, oid, readJson, route } from "@/lib/http";
import { writeAudit } from "@/lib/audit";
import { now } from "@/lib/clock";
import type { Role, UserDoc } from "@/lib/types";

export const dynamic = "force-dynamic";

export const PATCH = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const admin = await requireUser("admin");
  const id = oid((await params).id);
  const b = await readJson<Record<string, unknown>>(req);
  const { users } = await cols();
  const before = await users.findOne({ _id: id });
  if (!before) throw notFound("User not found");
  const set: Partial<UserDoc> = {};
  if (typeof b.name === "string" && b.name.trim()) set.name = b.name.trim().slice(0, 200);
  if (typeof b.designation === "string") set.designation = b.designation.trim().slice(0, 200) || null;
  if (typeof b.role === "string") {
    if (!["contractor", "officer", "admin"].includes(b.role)) throw badRequest("Bad role");
    set.role = b.role as Role;
  }
  const targetRole = set.role ?? before.role;
  if (typeof b.company === "string") {
    const trimmed = b.company.trim().slice(0, 200);
    if (targetRole === "contractor" && !trimmed) throw badRequest("Company is required for contractor users");
    set.company = trimmed || null;
  } else if (targetRole === "contractor" && !before.company) {
    throw badRequest("Company is required for contractor users");
  }
  if (typeof b.active === "boolean") {
    if (id.equals(admin._id) && !b.active) throw badRequest("You cannot deactivate yourself");
    set.active = b.active;
  }
  if ("alternateId" in b) {
    const a = b.alternateId as string | null;
    if (a) {
      if (!ObjectId.isValid(a)) throw badRequest("Invalid alternate officer");
      if (id.equals(new ObjectId(a))) throw badRequest("An officer cannot be their own alternate");
      const alt = await users.findOne({ _id: new ObjectId(a), role: { $in: ["officer", "admin"] }, active: true });
      if (!alt) throw badRequest("Alternate must be an active officer or admin");
      set.alternateId = alt._id;
    } else {
      set.alternateId = null;
    }
  }
  const fields = Object.keys(set);
  if (typeof b.password === "string" && b.password) {
    if (b.password.length < 6) throw badRequest("Password must be at least 6 characters");
    set.passwordHash = await hashPassword(b.password);
  }
  if (!Object.keys(set).length) return { ok: true };
  await users.updateOne({ _id: id }, { $set: set });
  const at = await now();
  const pick = (u: Partial<UserDoc>) => Object.fromEntries(fields.map((f) => [f, (u as Record<string, unknown>)[f]]));
  if (fields.length) await writeAudit({ actor: admin, at, entity: "user", entityId: id, action: "user_updated", before: pick(before), after: pick({ ...before, ...set }) });
  if (set.passwordHash) await writeAudit({ actor: admin, at, entity: "user", entityId: id, action: "password_reset", note: `Password reset for ${before.email}` });
  return { ok: true };
});
