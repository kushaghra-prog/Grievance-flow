import { ObjectId } from "mongodb";
import { cols } from "./db";
import type { AuditDoc, SessionUser } from "./types";

export type Actor = SessionUser | "system";

export function actorFields(actor: Actor) {
  if (actor === "system") return { actorId: null, actorName: "System", actorRole: "system" as const };
  return { actorId: actor._id, actorName: actor.name, actorRole: actor.role };
}

const norm = (v: unknown): unknown => {
  if (v instanceof ObjectId) return v.toHexString();
  if (v === undefined) return null;
  return v;
};
const same = (a: unknown, b: unknown) => JSON.stringify(norm(a)) === JSON.stringify(norm(b));

export interface AuditInput {
  actor: Actor;
  at: Date;
  entity: string;
  entityId: string | ObjectId;
  grievanceId?: ObjectId | null;
  action: string;
  internal?: boolean;
  /** Field-level changes. One audit row is written per changed field. */
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  fields?: string[];
  /** Deterministic key prefix: makes the write idempotent (used by escalation). */
  key?: string;
  note?: string;
}

export async function writeAudit(input: AuditInput) {
  const { audit } = await cols();
  const base = {
    at: input.at,
    ...actorFields(input.actor),
    entity: input.entity,
    entityId: typeof input.entityId === "string" ? input.entityId : input.entityId.toHexString(),
    grievanceId: input.grievanceId ?? null,
    action: input.action,
    internal: input.internal ?? false,
  };
  const rows: Omit<AuditDoc, "_id">[] = [];
  const fields = input.fields ?? Object.keys({ ...(input.before ?? {}), ...(input.after ?? {}) });
  for (const f of fields) {
    const o = input.before?.[f];
    const n = input.after?.[f];
    if (input.before && input.after && same(o, n)) continue;
    rows.push({ ...base, field: f, oldValue: norm(o) ?? null, newValue: norm(n) ?? null, ...(input.key ? { key: `${input.key}:${f}` } : {}) });
  }
  if (!rows.length) {
    rows.push({ ...base, field: null, oldValue: null, newValue: input.note ?? null, ...(input.key ? { key: input.key } : {}) });
  }
  try {
    await audit.insertMany(rows as AuditDoc[], { ordered: false });
  } catch (e: unknown) {
    // Duplicate key = this exact event was already recorded by another server copy.
    if ((e as { code?: number }).code !== 11000) throw e;
  }
}
