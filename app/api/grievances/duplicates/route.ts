import { ObjectId } from "mongodb";
import { requireUser } from "@/lib/auth";
import { route } from "@/lib/http";
import { findDuplicates } from "@/lib/grievances";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const user = await requireUser("contractor");
  const u = new URL(req.url);
  const packageId = u.searchParams.get("packageId") ?? "";
  const category = u.searchParams.get("category") ?? "";
  const subject = u.searchParams.get("subject") ?? "";
  if (!ObjectId.isValid(packageId) || !category || subject.trim().length < 4) return { duplicates: [] };
  return { duplicates: await findDuplicates(user, { packageId: new ObjectId(packageId), category, subject }) };
});
