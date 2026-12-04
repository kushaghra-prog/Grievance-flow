import { requireUser } from "@/lib/auth";
import { cols } from "@/lib/db";
import { route } from "@/lib/http";
import { createGrievance, filesFromForm, maybeSweep, visibilityFilter } from "@/lib/grievances";
import { plain } from "@/lib/plain";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const user = await requireUser();
  await maybeSweep();
  const { grievances } = await cols();
  const list = await grievances.find(visibilityFilter(user)).sort({ createdAt: -1 }).limit(500).toArray();
  return { grievances: plain(list) };
});

export const POST = route(async (req) => {
  const user = await requireUser("contractor");
  const form = await req.formData();
  const files = await filesFromForm(form);
  const get = (k: string) => (form.get(k) as string | null) ?? "";
  return createGrievance(
    user,
    {
      packageId: get("packageId"),
      category: get("category"),
      subject: get("subject"),
      description: get("description"),
      amount: get("amount"),
      reference: get("reference"),
      linkToId: get("linkToId") || null,
      ignoreDuplicates: get("ignoreDuplicates") === "true",
    },
    files,
  );
});
