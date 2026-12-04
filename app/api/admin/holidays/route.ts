import { ObjectId } from "mongodb";
import { requireUser } from "@/lib/auth";
import { cols } from "@/lib/db";
import { badRequest, notFound, oid, readJson, route, str } from "@/lib/http";
import { writeAudit } from "@/lib/audit";
import { now } from "@/lib/clock";

export const dynamic = "force-dynamic";

export const POST = route(async (req) => {
  const admin = await requireUser("admin");
  const b = await readJson<Record<string, string>>(req);
  const date = str(b.date, "Date", { max: 10 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw badRequest("Date must be YYYY-MM-DD");
  const doc = { _id: new ObjectId(), date, name: str(b.name, "Name", { max: 120 }) };
  const { holidays } = await cols();
  if (await holidays.findOne({ date })) throw badRequest("That date is already a holiday");
  await holidays.insertOne(doc);
  await writeAudit({ actor: admin, at: await now(), entity: "holiday", entityId: doc._id, action: "holiday_added", before: null, after: { date, name: doc.name } });
  return { ok: true };
});

export const DELETE = route(async (req) => {
  const admin = await requireUser("admin");
  const id = oid(new URL(req.url).searchParams.get("id"));
  const { holidays } = await cols();
  const h = await holidays.findOneAndDelete({ _id: id });
  if (!h) throw notFound();
  await writeAudit({ actor: admin, at: await now(), entity: "holiday", entityId: id, action: "holiday_removed", before: { date: h.date, name: h.name }, after: null });
  return { ok: true };
});
