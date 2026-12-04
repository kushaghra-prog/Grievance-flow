import type { ObjectId } from "mongodb";
import { cols } from "./db";
import type { GrievanceDoc, OutboxDoc } from "./types";

export interface NotifyInput {
  at: Date;
  event: string;
  subject: string;
  body: string;
  grievance?: Pick<GrievanceDoc, "_id" | "number"> | null;
  recipients: (ObjectId | null | undefined)[];
  /** Deterministic key: same key twice = written once (idempotent across server copies). */
  key?: string;
}

/** Writes one email and one in-app message per recipient into the outbox table. */
export async function notify(n: NotifyInput) {
  const { outbox, users } = await cols();
  const ids = [...new Map(n.recipients.filter(Boolean).map((id) => [id!.toHexString(), id!])).values()];
  if (!ids.length) return;
  const people = await users.find({ _id: { $in: ids } }, { projection: { email: 1 } }).toArray();
  const docs: Omit<OutboxDoc, "_id">[] = [];
  for (const p of people) {
    for (const channel of ["email", "in_app"] as const) {
      docs.push({
        ...(n.key ? { key: `${n.key}:${p._id.toHexString()}:${channel}` } : {}),
        userId: p._id,
        to: p.email,
        channel,
        event: n.event,
        subject: n.subject,
        body: n.body,
        grievanceId: n.grievance?._id ?? null,
        grievanceNumber: n.grievance?.number ?? null,
        createdAt: n.at,
        read: false,
        status: "queued",
      });
    }
  }
  try {
    await outbox.insertMany(docs as OutboxDoc[], { ordered: false });
  } catch (e: unknown) {
    if ((e as { code?: number }).code !== 11000) throw e;
  }
}
