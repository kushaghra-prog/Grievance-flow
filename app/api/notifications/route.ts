import { ObjectId } from "mongodb";
import { requireUser } from "@/lib/auth";
import { cols } from "@/lib/db";
import { readJson, route } from "@/lib/http";
import { plain } from "@/lib/plain";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const user = await requireUser();
  const { outbox } = await cols();
  const list = await outbox.find({ userId: user._id }).sort({ createdAt: -1, _id: -1 }).limit(300).toArray();
  return { notifications: plain(list) };
});

/** Mark read: { ids: string[] } or { all: true } */
export const POST = route(async (req) => {
  const user = await requireUser();
  const body = await readJson<{ ids?: string[]; all?: boolean }>(req);
  const { outbox } = await cols();
  const filter = body.all
    ? { userId: user._id, channel: "in_app" as const, read: false }
    : { userId: user._id, _id: { $in: (body.ids ?? []).filter(ObjectId.isValid).map((i) => new ObjectId(i)) } };
  const r = await outbox.updateMany(filter, { $set: { read: true } });
  return { updated: r.modifiedCount };
});
