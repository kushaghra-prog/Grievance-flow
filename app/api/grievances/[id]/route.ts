import { requireUser } from "@/lib/auth";
import { oid, route } from "@/lib/http";
import { listAttachments, listHistory, listMessages, loadVisible, sweepOne } from "@/lib/grievances";
import { plain } from "@/lib/plain";

export const dynamic = "force-dynamic";

/** Grievance detail. For contractors the message, attachment and history lists are filtered to public items. */
export const GET = route<{ params: Promise<{ id: string }> }>(async (_req, { params }) => {
  const user = await requireUser();
  const id = oid((await params).id);
  await loadVisible(user, id);
  await sweepOne(id);
  const g = await loadVisible(user, id);
  const [messages, attachments, history] = await Promise.all([listMessages(user, g), listAttachments(user, g), listHistory(user, g)]);
  return plain({ grievance: g, messages, attachments, history });
});
