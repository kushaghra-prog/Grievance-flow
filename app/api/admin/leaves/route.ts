import { ObjectId } from "mongodb";
import { requireUser } from "@/lib/auth";
import { cols } from "@/lib/db";
import { badRequest, notFound, oid, readJson, route } from "@/lib/http";
import { writeAudit } from "@/lib/audit";
import { now } from "@/lib/clock";

export const dynamic = "force-dynamic";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const POST = route(async (req) => {
  const admin = await requireUser("admin");
  const b = await readJson<Record<string, string>>(req);
  const officerId = oid(b.officerId);
  const alternateId = oid(b.alternateId);
  if (officerId.equals(alternateId)) throw badRequest("The alternate must be someone else");
  if (!DATE.test(b.from ?? "") || !DATE.test(b.to ?? "")) throw badRequest("Dates must be YYYY-MM-DD");
  if (b.to < b.from) throw badRequest("'To' is before 'From'");

  const { leaves, users } = await cols();
  const validCount = await users.countDocuments({ _id: { $in: [officerId, alternateId] }, role: { $in: ["officer", "admin"] }, active: true });
  if (validCount !== 2) throw badRequest("Both officer and alternate must be active officers or admins");

  const doc = {
    _id: new ObjectId(),
    officerId,
    alternateId,
    from: b.from,
    to: b.to,
    reason: (b.reason ?? "").trim().slice(0, 300),
  };
  await leaves.insertOne(doc);
  await writeAudit({ actor: admin, at: await now(), entity: "leave", entityId: doc._id, action: "leave_added", before: null, after: doc });
  return { ok: true };
});

export const DELETE = route(async (req) => {
  const admin = await requireUser("admin");
  const id = oid(new URL(req.url).searchParams.get("id"));
  const { leaves } = await cols();
  const l = await leaves.findOneAndDelete({ _id: id });
  if (!l) throw notFound();
  await writeAudit({ actor: admin, at: await now(), entity: "leave", entityId: id, action: "leave_removed", before: l, after: null });
  return { ok: true };
});
