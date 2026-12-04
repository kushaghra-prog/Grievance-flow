import { requireUser } from "@/lib/auth";
import { badRequest, oid, route } from "@/lib/http";
import { loadVisible } from "@/lib/grievances";
import { ackLetterPdf } from "@/lib/exporters";

export const dynamic = "force-dynamic";

export const GET = route<{ params: Promise<{ id: string }> }>(async (_req, { params }) => {
  const user = await requireUser();
  const g = await loadVisible(user, oid((await params).id));
  if (!g.acknowledgedAt) throw badRequest("The letter is available once the grievance has been acknowledged");
  const bytes = await ackLetterPdf(g);
  return new Response(Buffer.from(bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${g.number}-acknowledgement.pdf"`,
    },
  });
});
