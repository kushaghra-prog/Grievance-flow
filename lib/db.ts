import { MongoClient, type Db, type Collection } from "mongodb";
import type {
  AttachmentDoc,
  AuditDoc,
  GrievanceDoc,
  HolidayDoc,
  LeaveDoc,
  MessageDoc,
  OutboxDoc,
  PackageDoc,
  RoutingDoc,
  UserDoc,
} from "./types";

type G = typeof globalThis & {
  _mongoClient?: Promise<MongoClient>;
  _mongoIndexes?: Promise<void>;
  _mongoUriOverride?: string;
};
const g = globalThis as G;

/** Tests can point the app at an in-memory server. */
export function setMongoUriForTests(uri: string, dbName = "test") {
  g._mongoUriOverride = uri;
  process.env.MONGODB_DB = dbName;
  g._mongoClient = undefined;
  g._mongoIndexes = undefined;
}

function client(): Promise<MongoClient> {
  const uri = g._mongoUriOverride ?? process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set. Copy .env.example to .env.local and fill it in.");
  if (!g._mongoClient) {
    g._mongoClient = new MongoClient(uri, { maxPoolSize: 10 }).connect();
  }
  return g._mongoClient;
}

export async function getDb(): Promise<Db> {
  const c = await client();
  const db = c.db(process.env.MONGODB_DB || "grievance_portal");
  if (!g._mongoIndexes) g._mongoIndexes = ensureIndexes(db).catch((e) => {
    g._mongoIndexes = undefined;
    throw e;
  });
  await g._mongoIndexes;
  return db;
}

export async function closeDb() {
  if (g._mongoClient) (await g._mongoClient).close();
  g._mongoClient = undefined;
  g._mongoIndexes = undefined;
}

async function ensureIndexes(db: Db) {
  await Promise.all([
    db.collection("users").createIndex({ email: 1 }, { unique: true }),
    db.collection("packages").createIndex({ code: 1 }, { unique: true }),
    db.collection("routing").createIndex({ packageId: 1, category: 1 }, { unique: true }),
    db.collection("holidays").createIndex({ date: 1 }, { unique: true }),
    db.collection("leaves").createIndex({ officerId: 1, from: 1 }),
    db.collection("grievances").createIndex({ number: 1 }, { unique: true }),
    db.collection("grievances").createIndex({ nextDueAt: 1 }),
    db.collection("grievances").createIndex({ status: 1, autoCloseAt: 1 }),
    db.collection("grievances").createIndex({ company: 1, createdAt: -1 }),
    db.collection("grievances").createIndex({ "assignments.officerId": 1 }),
    db.collection("messages").createIndex({ grievanceId: 1, createdAt: 1 }),
    db.collection("attachments").createIndex({ grievanceId: 1 }),
    db.collection("outbox").createIndex({ userId: 1, createdAt: -1 }),
    db.collection("outbox").createIndex({ key: 1 }, { unique: true, partialFilterExpression: { key: { $type: "string" } } }),
    db.collection("audit").createIndex({ grievanceId: 1, at: 1 }),
    db.collection("audit").createIndex({ at: -1 }),
    db.collection("audit").createIndex({ key: 1 }, { unique: true, partialFilterExpression: { key: { $type: "string" } } }),
  ]);
}

export async function cols() {
  const db = await getDb();
  return {
    db,
    users: db.collection<UserDoc>("users"),
    packages: db.collection<PackageDoc>("packages"),
    routing: db.collection<RoutingDoc>("routing"),
    holidays: db.collection<HolidayDoc>("holidays"),
    leaves: db.collection<LeaveDoc>("leaves"),
    grievances: db.collection<GrievanceDoc>("grievances"),
    messages: db.collection<MessageDoc>("messages"),
    attachments: db.collection<AttachmentDoc>("attachments"),
    outbox: db.collection<OutboxDoc>("outbox"),
    audit: db.collection<AuditDoc>("audit"),
    settings: db.collection<{ _id: string; [k: string]: unknown }>("settings"),
    counters: db.collection<{ _id: string; seq: number }>("counters"),
  };
}

export type Cols = Awaited<ReturnType<typeof cols>>;
export type { Collection };
