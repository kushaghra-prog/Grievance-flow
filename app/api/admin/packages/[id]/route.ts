import { requireUser } from "@/lib/auth";
import { cols } from "@/lib/db";
import { notFound, oid, readJson, route } from "@/lib/http";
import { writeAudit } from "@/lib/audit";
import { now } from "@/lib/clock";
import type { PackageDoc } from "@/lib/types";

export const dynamic = "force-dynamic";

export const PATCH = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const admin = await requireUser("admin");
  const id = oid((await params).id);
  const b = await readJson<Record<string, unknown>>(req);
  const { packages } = await cols();
  const before = await packages.findOne({ _id: id });
  if (!before) throw notFound();
  const set: Partial<PackageDoc> = {};
  if (typeof b.name === "string" && b.name.trim()) set.name = b.name.trim().slice(0, 200);
  if (typeof b.company === "string" && b.company.trim()) set.company = b.company.trim().slice(0, 200);
  if (typeof b.active === "boolean") set.active = b.active;
  if (!Object.keys(set).length) return { ok: true };
  await packages.updateOne({ _id: id }, { $set: set });
  await writeAudit({ actor: admin, at: await now(), entity: "package", entityId: id, action: "package_updated", before, after: { ...before, ...set }, fields: Object.keys(set) });
  return { ok: true };
});
