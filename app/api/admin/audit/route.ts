import type { Filter } from "mongodb";
import { requireUser } from "@/lib/auth";
import { cols } from "@/lib/db";
import { route } from "@/lib/http";
import { plain } from "@/lib/plain";
import type { AuditDoc } from "@/lib/types";

export const dynamic = "force-dynamic";

const PAGE = 100;

/** Read-only audit log access for admins. Mutation methods are intentionally absent to preserve immutability. */
export const GET = route(async (req) => {
  await requireUser("admin");
  const sp = new URL(req.url).searchParams;
  const entity = sp.get("entity")?.trim() || "";
  const page = Math.max(0, Number(sp.get("page") ?? 0) || 0);
  const { audit } = await cols();
  const filter: Filter<AuditDoc> = entity ? { entity } : {};
  const [rows, total] = await Promise.all([
    audit.find(filter).sort({ at: -1, _id: -1 }).skip(page * PAGE).limit(PAGE).toArray(),
    audit.countDocuments(filter),
  ]);
  return { total, page, pageSize: PAGE, rows: plain(rows) };
});
