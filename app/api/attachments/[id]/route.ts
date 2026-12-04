import { requireUser } from "@/lib/auth";
import { cols } from "@/lib/db";
import { notFound, oid, route } from "@/lib/http";
import { loadVisible } from "@/lib/grievances";

export const dynamic = "force-dynamic";

export const GET = route<{ params: Promise<{ id: string }> }>(async (_req, { params }) => {
  const user = await requireUser();
  const { attachments } = await cols();
  const filter = user.role === "contractor" ? { _id: oid((await params).id), internal: false } : { _id: oid((await params).id) };
  const a = await attachments.findOne(filter);
  if (!a || (user.role === "contractor" && a.internal)) throw notFound("File not found");
  await loadVisible(user, a.grievanceId); // must be able to see the grievance too
  const safeAscii = a.filename.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_");
  return new Response(Buffer.from(a.data.buffer), {
    headers: {
      "content-type": a.contentType || "application/octet-stream",
      "content-disposition": `attachment; filename="${safeAscii}"; filename*=UTF-8''${encodeURIComponent(a.filename)}`,
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    },
  });
});
