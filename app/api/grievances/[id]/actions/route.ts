import { requireUser } from "@/lib/auth";
import { oid, route } from "@/lib/http";
import { filesFromForm, performAction, type Action } from "@/lib/grievances";

export const dynamic = "force-dynamic";

export const POST = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const user = await requireUser();
  const id = oid((await params).id);
  const form = await req.formData();
  const files = await filesFromForm(form);
  const rating = form.get("rating");
  const g = await performAction(
    user,
    id,
    {
      action: String(form.get("action") ?? "") as Action,
      body: String(form.get("body") ?? ""),
      rating: rating ? Number(rating) : null,
    },
    files,
  );
  return { ok: true, status: g.status, level: g.level };
});
