import { ObjectId } from "mongodb";
import { hashPassword, requireUser } from "@/lib/auth";
import { cols } from "@/lib/db";
import { badRequest, readJson, route, str } from "@/lib/http";
import { writeAudit } from "@/lib/audit";
import { now } from "@/lib/clock";
import { plain } from "@/lib/plain";
import type { Role, UserDoc } from "@/lib/types";

export const dynamic = "force-dynamic";

const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const GET = route(async () => {
  await requireUser("admin");
  const { users } = await cols();
  return { users: plain(await users.find({}, { projection: { passwordHash: 0 } }).sort({ role: 1, name: 1 }).toArray()) };
});

export const POST = route(async (req) => {
  const admin = await requireUser("admin");
  const b = await readJson<Record<string, string>>(req);
  const role = b.role as Role;
  if (!["contractor", "officer", "admin"].includes(role)) throw badRequest("Choose a role");
  const email = str(b.email, "Email", { max: 200 }).toLowerCase();
  if (!EMAIL_RX.test(email)) throw badRequest("Enter a valid email address");
  const password = str(b.password, "Password", { max: 200 });
  if (password.length < 6) throw badRequest("Password must be at least 6 characters");
  const company = role === "contractor" ? str(b.company, "Company", { max: 200 }) : null;
  const { users } = await cols();
  if (await users.findOne({ email })) throw badRequest("A user with this email already exists");

  let alternateId: ObjectId | null = null;
  if (b.alternateId) {
    if (!ObjectId.isValid(b.alternateId)) throw badRequest("Invalid alternate officer");
    const alt = await users.findOne({ _id: new ObjectId(b.alternateId), role: { $in: ["officer", "admin"] }, active: true });
    if (!alt) throw badRequest("Alternate must be an active officer or admin");
    alternateId = alt._id;
  }

  const doc: UserDoc = {
    _id: new ObjectId(),
    email,
    name: str(b.name, "Name", { max: 200 }),
    role,
    company,
    designation: b.designation?.trim().slice(0, 200) || null,
    alternateId,
    passwordHash: await hashPassword(password),
    active: true,
    createdAt: await now(),
  };
  await users.insertOne(doc);
  const { passwordHash, ...safe } = doc;
  void passwordHash;
  await writeAudit({ actor: admin, at: await now(), entity: "user", entityId: doc._id, action: "user_created", before: null, after: { ...safe } });
  return { id: doc._id.toHexString() };
});
