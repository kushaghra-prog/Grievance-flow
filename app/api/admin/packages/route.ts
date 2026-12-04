import { ObjectId } from "mongodb";
import { requireUser } from "@/lib/auth";
import { cols } from "@/lib/db";
import { badRequest, readJson, route, str } from "@/lib/http";
import { writeAudit } from "@/lib/audit";
import { now } from "@/lib/clock";

export const dynamic = "force-dynamic";

export const POST = route(async (req) => {
  const admin = await requireUser("admin");
  const b = await readJson<Record<string, string>>(req);
  const code = str(b.code, "Code", { max: 40 }).toUpperCase();
  if (!/^[A-Z0-9_-]{2,40}$/.test(code)) throw badRequest("Code must be 2–40 characters (A–Z, 0–9, -, _)");
  const doc = {
    _id: new ObjectId(),
    code,
    name: str(b.name, "Name", { max: 200 }),
    company: str(b.company, "Contractor company", { max: 200 }),
    active: true,
  };
  const { packages } = await cols();
  if (await packages.findOne({ code: doc.code })) throw badRequest("Package code already exists");
  try {
    await packages.insertOne(doc);
  } catch (e: unknown) {
    if ((e as { code?: number }).code === 11000) throw badRequest("Package code already exists");
    throw e;
  }
  await writeAudit({ actor: admin, at: await now(), entity: "package", entityId: doc._id, action: "package_created", before: null, after: doc });
  return { id: doc._id.toHexString() };
});
