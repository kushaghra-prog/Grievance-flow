import { ObjectId } from "mongodb";
import { requireUser } from "@/lib/auth";
import { cols } from "@/lib/db";
import { badRequest, oid, readJson, route } from "@/lib/http";
import { writeAudit } from "@/lib/audit";
import { now } from "@/lib/clock";
import { CATEGORIES, type Category } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Create or update one routing row (package + category -> officer per level).
 * Grievances copy their officers at creation, so edits here only affect new grievances.
 */
export const PUT = route(async (req) => {
  const admin = await requireUser("admin");
  const b = await readJson<Record<string, string>>(req);
  const packageId = oid(b.packageId);
  const categories: Category[] = b.category === "*" ? [...CATEGORIES] : [b.category as Category];
  if (!categories.every((c) => CATEGORIES.includes(c))) throw badRequest("Choose a category");
  const { routing, users } = await cols();
  const ids = [b.level1, b.level2, b.level3].map((x) => oid(x));
  const officers = await users.countDocuments({ _id: { $in: ids }, role: { $in: ["officer", "admin"] }, active: true });
  if (officers !== new Set(ids.map(String)).size) throw badRequest("Pick an active officer for every level");
  const at = await now();
  for (const category of categories) {
    const before = await routing.findOne({ packageId, category });
    const after = { level1: ids[0], level2: ids[1], level3: ids[2] };
    await routing.updateOne(
      { packageId, category },
      { $set: { ...after, updatedAt: at }, $setOnInsert: { _id: new ObjectId() } },
      { upsert: true },
    );
    await writeAudit({
      actor: admin, at, entity: "routing", entityId: `${packageId.toHexString()}:${category}`, action: before ? "routing_updated" : "routing_created",
      before: before ? { level1: before.level1, level2: before.level2, level3: before.level3 } : null,
      after,
      fields: ["level1", "level2", "level3"],
    });
  }
  return { ok: true, updated: categories.length };
});
