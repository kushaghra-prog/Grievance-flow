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
  const doc = {
    _id: new ObjectId(),
    code: str(b.code, "Code", { max: 40 }).toUpperCase(),
    name: str(b.name, "Name", { max: 200 }),
    company: str(b.company, "Contractor company", { max: 200 }),
    active: true,
  };
  const { packages } = await cols();
  if (await packages.findOne({ code: doc.code })) throw badRequest("Package code already exists");
  await packages.insertOne(doc);
  await writeAudit({ actor: admin, at: await now(), entity: "package", entityId: doc._id, action: "package_created", before: null, after: doc });
  return { id: doc._id.toHexString() };
});
