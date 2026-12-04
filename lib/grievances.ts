import { Binary, ObjectId, type Filter } from "mongodb";
import { cols } from "./db";
import { now as clockNow } from "./clock";
import { getCalendar, getConfig } from "./config";
import { writeAudit, type Actor } from "./audit";
import { notify } from "./notify";
import { badRequest, conflict, forbidden, notFound } from "./http";
import {
  activeDue,
  canOfficerMove,
  closeWindowEnd,
  planCreate,
  planEscalation,
  planReopen,
  planResume,
} from "./sla";
import { similarity, SIMILAR_THRESHOLD } from "./similarity";
import { formatPaused, istDateKey, type Calendar } from "./workcal";
import { fmtIST } from "./format";
import {
  CATEGORIES,
  type Assignment,
  type Category,
  type Config,
  type GrievanceDoc,
  type Level,
  type MessageKind,
  type SessionUser,
  type Status,
} from "./types";

export const OPEN_STATUSES: Status[] = ["Submitted", "Acknowledged", "Under review", "Awaiting contractor", "Reopened"];
export const MAX_FILE_BYTES = 4 * 1024 * 1024;

// ------------------------------------------------------------------ visibility

export function visibilityFilter(user: SessionUser): Filter<GrievanceDoc> {
  if (user.role === "admin") return {};
  if (user.role === "contractor") return { company: user.company ?? "__no_company__" };
  return { "assignments.officerId": user._id };
}

export async function loadVisible(user: SessionUser, id: ObjectId): Promise<GrievanceDoc> {
  const { grievances } = await cols();
  const g = await grievances.findOne({ $and: [{ _id: id }, visibilityFilter(user)] });
  if (!g) throw notFound("Grievance not found");
  return g;
}

export function isCurrentOfficer(user: SessionUser, g: GrievanceDoc) {
  return user.role === "admin" || (user.role === "officer" && g.currentOfficerId.equals(user._id));
}

// ------------------------------------------------------------------ assignment (Variant D)

export async function resolveAssignee(officerId: ObjectId, at: Date, cfg: Config) {
  const { users, leaves } = await cols();
  const original = await users.findOne({ _id: officerId });
  if (!original) throw badRequest("Routed officer no longer exists");
  let current = original;
  if (cfg.variants.D) {
    const key = istDateKey(at);
    const seen = new Set([original._id.toHexString()]);
    for (let i = 0; i < 5; i++) {
      const leave = await leaves.findOne({ officerId: current._id, from: { $lte: key }, to: { $gte: key } });
      if (!leave) break;
      const alt = await users.findOne({ _id: leave.alternateId, active: true });
      if (!alt || seen.has(alt._id.toHexString())) break;
      seen.add(alt._id.toHexString());
      current = alt;
    }
  }
  return {
    officerId: current._id,
    officerName: current.name,
    onBehalfOf: current._id.equals(original._id) ? null : { officerId: original._id, officerName: original.name },
  };
}

const assigneeLabel = (a: { officerName: string; onBehalfOf?: { officerName: string } | null }) =>
  a.onBehalfOf ? `${a.officerName} (alternate for ${a.onBehalfOf.officerName}, on leave)` : a.officerName;

// ------------------------------------------------------------------ commit with optimistic locking

function snap(g: GrievanceDoc) {
  return {
    status: g.status,
    level: g.level,
    currentOfficer: g.currentOfficerName,
    ackDueAt: g.ack?.dueAt ?? null,
    resolveDueAt: g.resolve.dueAt,
    resolveOriginalDueAt: g.resolve.originalDueAt,
    breached: g.breached,
    acknowledgedAt: g.acknowledgedAt,
    resolvedAt: g.resolvedAt,
    closedAt: g.closedAt,
    reopenCount: g.reopenCount,
    rating: g.rating,
  };
}

interface CommitOpts {
  actor: Actor;
  at: Date;
  action: string;
  key?: string;
  /** Throw 409 on a lost race (user actions) or just return null (background sweep). */
  quietOnConflict?: boolean;
  extraFilter?: Filter<GrievanceDoc>;
}

async function commit(g: GrievanceDoc, patch: Partial<GrievanceDoc>, o: CommitOpts): Promise<GrievanceDoc | null> {
  const { grievances } = await cols();
  const next: GrievanceDoc = { ...g, ...patch };
  next.nextDueAt = activeDue(next);
  next.updatedAt = o.at;
  const { _id, version, ...rest } = { ...patch, nextDueAt: next.nextDueAt, updatedAt: o.at } as GrievanceDoc;
  void _id;
  void version;
  const res = await grievances.updateOne(
    { _id: g._id, version: g.version, ...(o.extraFilter ?? {}) },
    { $set: rest, $inc: { version: 1 } },
  );
  if (res.matchedCount === 0) {
    if (o.quietOnConflict) return null;
    throw conflict("This grievance was changed by someone else (or escalated) a moment ago. Reload and try again.");
  }
  next.version = g.version + 1;
  await writeAudit({
    actor: o.actor,
    at: o.at,
    entity: "grievance",
    entityId: g._id,
    grievanceId: g._id,
    action: o.action,
    before: snap(g),
    after: snap(next),
    key: o.key,
    note: o.action,
  });
  return next;
}

function endCurrentAssignment(list: Assignment[], at: Date, outcome: Assignment["outcome"]): Assignment[] {
  const copy = list.map((a) => ({ ...a }));
  for (let i = copy.length - 1; i >= 0; i--) {
    if (!copy[i].endedAt) {
      copy[i].endedAt = at;
      copy[i].outcome = outcome;
      break;
    }
  }
  return copy;
}

// ------------------------------------------------------------------ attachments & messages

export interface UploadedFile {
  name: string;
  type: string;
  size: number;
  bytes: Uint8Array;
}

export async function filesFromForm(form: FormData): Promise<UploadedFile[]> {
  const out: UploadedFile[] = [];
  let totalBytes = 0;
  for (const v of form.getAll("files")) {
    if (typeof v === "string" || !v || (v as File).size === 0) continue;
    const f = v as File;
    if (f.size > MAX_FILE_BYTES) throw badRequest(`${f.name} is larger than 4 MB`);
    totalBytes += f.size;
    if (totalBytes > MAX_FILE_BYTES) throw badRequest("Total attachments size exceeds 4 MB");
    const cleanName = (f.name.split(/[/\\]/).pop() || "attachment").replace(/[\r\n\0]/g, "_").slice(0, 200);
    out.push({
      name: cleanName,
      type: f.type || "application/octet-stream",
      size: f.size,
      bytes: new Uint8Array(await f.arrayBuffer()),
    });
  }
  return out;
}

async function saveFiles(g: Pick<GrievanceDoc, "_id">, files: UploadedFile[], user: SessionUser, internal: boolean, at: Date) {
  if (!files.length) return [];
  const { attachments } = await cols();
  const docs = files.map((f) => ({
    _id: new ObjectId(),
    grievanceId: g._id,
    filename: f.name.slice(0, 200),
    contentType: f.type,
    size: f.size,
    data: new Binary(Buffer.from(f.bytes)),
    internal,
    uploadedBy: user._id,
    uploadedByName: user.name,
    uploadedAt: at,
  }));
  await attachments.insertMany(docs);
  return docs.map((d) => d._id);
}

async function addMessage(g: Pick<GrievanceDoc, "_id">, user: SessionUser, kind: MessageKind, body: string, attachmentIds: ObjectId[], at: Date) {
  const { messages } = await cols();
  const internal = kind === "internal_note";
  await messages.insertOne({
    _id: new ObjectId(),
    grievanceId: g._id,
    authorId: user._id,
    authorName: user.name,
    authorRole: user.role,
    kind,
    internal,
    body,
    attachmentIds,
    createdAt: at,
  });
}

/** Messages a user may see. Contractors never receive internal notes: filtered in the query itself. */
export async function listMessages(user: SessionUser, g: GrievanceDoc) {
  const { messages } = await cols();
  const filter = user.role === "contractor" ? { grievanceId: g._id, internal: false } : { grievanceId: g._id };
  const list = await messages.find(filter).sort({ createdAt: 1 }).toArray();
  return user.role === "contractor" ? list.filter((m) => !m.internal) : list;
}

export async function listAttachments(user: SessionUser, g: GrievanceDoc) {
  const { attachments } = await cols();
  const filter = user.role === "contractor" ? { grievanceId: g._id, internal: false } : { grievanceId: g._id };
  const list = await attachments.find(filter, { projection: { data: 0 } }).sort({ uploadedAt: 1 }).toArray();
  return user.role === "contractor" ? list.filter((a) => !a.internal) : list;
}

export async function listHistory(user: SessionUser, g: GrievanceDoc) {
  const { audit } = await cols();
  const filter = user.role === "contractor" ? { grievanceId: g._id, internal: false } : { grievanceId: g._id };
  const list = await audit.find(filter).sort({ at: 1, _id: 1 }).toArray();
  return user.role === "contractor" ? list.filter((a) => !a.internal) : list;
}

// ------------------------------------------------------------------ duplicates

export async function findDuplicates(
  user: SessionUser,
  input: { packageId: ObjectId; category: string; subject: string },
  at?: Date,
) {
  const { grievances } = await cols();
  const t = at ?? (await clockNow());
  const cfg = await getConfig();
  const since = new Date(t.getTime() - cfg.duplicateWindowDays * 86_400_000);
  const candidates = await grievances
    .find({ company: user.company ?? "__none__", packageId: input.packageId, category: input.category as Category, createdAt: { $gte: since } })
    .sort({ createdAt: -1 })
    .limit(50)
    .toArray();
  return candidates
    .map((g) => ({ g, score: similarity(input.subject, g.subject) }))
    .filter((x) => x.score >= SIMILAR_THRESHOLD)
    .sort((a, b) => b.score - a.score)
    .map(({ g, score }) => ({
      id: g._id.toHexString(),
      number: g.number,
      subject: g.subject,
      status: g.status,
      createdAt: g.createdAt.toISOString(),
      score: Math.round(score * 100),
    }));
}

// ------------------------------------------------------------------ create

export interface CreateInput {
  packageId: string;
  category: string;
  subject: string;
  description: string;
  amount?: string | number | null;
  reference?: string | null;
  linkToId?: string | null;
  ignoreDuplicates?: boolean;
}

async function nextNumber(at: Date) {
  const { counters } = await cols();
  const year = istDateKey(at).slice(0, 4);
  const doc = await counters.findOneAndUpdate({ _id: `grievance-${year}` }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: "after" });
  return `GRV-${year}-${String(doc!.seq).padStart(5, "0")}`;
}

export async function createGrievance(user: SessionUser, input: CreateInput, files: UploadedFile[] = []) {
  if (user.role !== "contractor") throw forbidden("Only contractors raise grievances");
  const { packages, routing, users, grievances } = await cols();
  if (!ObjectId.isValid(input.packageId)) throw badRequest("Choose a package");
  const pkg = await packages.findOne({ _id: new ObjectId(input.packageId), active: true });
  if (!pkg || pkg.company !== user.company) throw badRequest("You can only raise grievances on your company's packages");
  if (!CATEGORIES.includes(input.category as Category)) throw badRequest("Choose a valid category");
  const subject = (input.subject ?? "").trim();
  const description = (input.description ?? "").trim();
  if (!subject) throw badRequest("Subject is required");
  if (subject.length > 200) throw badRequest("Subject is too long (max 200)");
  if (!description) throw badRequest("Description is required");
  let amount: number | null = null;
  if (input.amount !== undefined && input.amount !== null && String(input.amount).trim() !== "") {
    amount = Number(String(input.amount).replace(/,/g, ""));
    if (!Number.isFinite(amount) || amount < 0) throw badRequest("Amount must be a positive number");
  }
  const reference = (input.reference ?? "").toString().trim() || null;
  const at = await clockNow();

  // Link to an earlier grievance instead of creating a new one
  if (input.linkToId) {
    if (!ObjectId.isValid(input.linkToId)) throw badRequest("Invalid grievance ID to link to");
    const earlier = await loadVisible(user, new ObjectId(input.linkToId));
    if (earlier.status === "Closed") throw badRequest("Cannot link to a closed grievance");
    if (!earlier.packageId.equals(pkg._id)) throw badRequest("Linked grievance belongs to a different package");
    const ids = await saveFiles(earlier, files, user, false, at);
    await addMessage(earlier, user, "linked_submission", `Subject: ${subject}\n\n${description}${amount != null ? `\n\nAmount: ₹${amount.toLocaleString("en-IN")}` : ""}${reference ? `\nReference: ${reference}` : ""}`, ids, at);
    await writeAudit({ actor: user, at, entity: "grievance", entityId: earlier._id, grievanceId: earlier._id, action: "linked_submission", note: `Contractor linked a new submission "${subject}" instead of raising a duplicate` });
    await notify({
      at, event: "linked_submission", grievance: earlier,
      subject: `${earlier.number}: contractor added a linked submission`,
      body: `${user.name} linked a new submission ("${subject}") to ${earlier.number} instead of raising a duplicate.`,
      recipients: [earlier.currentOfficerId, user._id],
    });
    return { linked: true, id: earlier._id.toHexString(), number: earlier.number };
  }

  if (!input.ignoreDuplicates) {
    const dups = await findDuplicates(user, { packageId: pkg._id, category: input.category, subject }, at);
    if (dups.length) throw conflict("A similar grievance was raised in the last 30 days", { duplicates: dups });
  }

  const route = await routing.findOne({ packageId: pkg._id, category: input.category as Category });
  if (!route) throw badRequest("No officer is set up for this package and category yet. Please contact the administrator.");
  const officerDocs = await users.find({ _id: { $in: [route.level1, route.level2, route.level3] } }).toArray();
  const nameOf = (id: ObjectId) => officerDocs.find((o) => o._id.equals(id))?.name ?? "Unknown";
  const routed = ([1, 2, 3] as Level[]).map((level) => {
    const officerId = level === 1 ? route.level1 : level === 2 ? route.level2 : route.level3;
    return { level, officerId, officerName: nameOf(officerId) };
  });

  const cfg = await getConfig();
  const cal = await getCalendar();
  const plan = planCreate(at, amount, cfg, cal);
  const assignee = await resolveAssignee(routed[plan.level - 1].officerId, at, cfg);
  const number = await nextNumber(at);

  const doc: GrievanceDoc = {
    _id: new ObjectId(),
    number,
    contractorId: user._id,
    contractorName: user.name,
    company: pkg.company,
    packageId: pkg._id,
    packageCode: pkg.code,
    packageName: pkg.name,
    category: input.category as Category,
    subject,
    description,
    amount,
    reference,
    status: "Submitted",
    level: plan.level,
    routed,
    currentOfficerId: assignee.officerId,
    currentOfficerName: assignee.officerName,
    assignments: [],
    slaUnit: plan.unit,
    ack: plan.ack,
    resolve: plan.resolve,
    nextDueAt: null,
    pausedAt: null,
    pauses: [],
    acknowledgedAt: null,
    breached: false,
    breachedAt: null,
    resolvedAt: null,
    firstResolvedAt: null,
    resolvedAtLevel: null,
    autoCloseAt: null,
    closedAt: null,
    autoClosed: false,
    reopenCount: 0,
    rating: null,
    ratingComment: null,
    linkedGrievanceIds: [],
    createdAt: at,
    updatedAt: at,
    version: 1,
  };
  doc.nextDueAt = activeDue(doc);
  doc.assignments = [{ level: plan.level, ...assignee, assignedAt: at, dueAt: doc.nextDueAt, endedAt: null, outcome: null }];
  await grievances.insertOne(doc);
  await saveFiles(doc, files, user, false, at);

  await writeAudit({
    actor: user, at, entity: "grievance", entityId: doc._id, grievanceId: doc._id, action: "created",
    before: null,
    after: { number, status: doc.status, level: doc.level, currentOfficer: assigneeLabel(assignee), category: doc.category, package: pkg.code, subject, amount, reference, ackDueAt: doc.ack?.dueAt ?? null, resolveDueAt: doc.resolve.dueAt },
  });
  const skipped = plan.level === 2 ? ` It started at Level 2 because the amount is over ₹${cfg.amountThreshold.toLocaleString("en-IN")}.` : "";
  await notify({
    at, event: "created", grievance: doc,
    subject: `${number} submitted: ${subject}`,
    body: `Grievance ${number} (${doc.category}, ${pkg.code}) was submitted and assigned to ${assigneeLabel(assignee)} at Level ${plan.level}. ${doc.ack ? `Acknowledge by ${fmtIST(doc.ack.dueAt)}, resolve by ${fmtIST(doc.resolve.dueAt)}.` : `Resolve by ${fmtIST(doc.resolve.dueAt)}.`}${skipped}`,
    recipients: [user._id, assignee.officerId],
  });
  return { linked: false, id: doc._id.toHexString(), number };
}

// ------------------------------------------------------------------ actions

export type Action =
  | "acknowledge"
  | "start_review"
  | "request_info"
  | "contractor_reply"
  | "comment"
  | "internal_note"
  | "resolve"
  | "accept"
  | "dispute"
  | "rate";

export interface ActionInput {
  action: Action;
  body?: string;
  rating?: number | null;
}

export async function performAction(user: SessionUser, id: ObjectId, input: ActionInput, files: UploadedFile[] = []) {
  await loadVisible(user, id); // visibility check first
  await sweepOne(id); // an overdue grievance escalates before anyone acts on it
  let g = await loadVisible(user, id);
  const at = await clockNow();
  const cfg = await getConfig();
  const cal = await getCalendar();
  const body = (input.body ?? "").trim();
  const officerOnly = () => {
    if (!isCurrentOfficer(user, g)) throw forbidden("Only the officer currently handling this grievance can do that");
  };
  const contractorOnly = () => {
    if (user.role !== "contractor") throw forbidden("Only the contractor can do that");
  };
  const move = (to: Status) => {
    if (!canOfficerMove(g.status, to)) throw badRequest(`Cannot move from ${g.status} to ${to}`);
  };
  const recipientsAll = [g.contractorId, g.currentOfficerId];
  const N = (subject: string, text: string, recipients = recipientsAll, event: string = input.action) =>
    notify({ at, event, grievance: g, subject: `${g.number}: ${subject}`, body: text, recipients });

  switch (input.action) {
    case "acknowledge": {
      officerOnly();
      move("Acknowledged");
      g = (await commit(g, { status: "Acknowledged", acknowledgedAt: g.acknowledgedAt ?? at }, { actor: user, at, action: "acknowledged" }))!;
      if (body) await addMessage(g, user, "comment", body, await saveFiles(g, files, user, false, at), at);
      await N("acknowledged", `${user.name} acknowledged grievance ${g.number}.`);
      break;
    }
    case "start_review": {
      officerOnly();
      move("Under review");
      g = (await commit(g, { status: "Under review" }, { actor: user, at, action: "under_review" }))!;
      await N("under review", `${user.name} started reviewing grievance ${g.number}.`);
      break;
    }
    case "request_info": {
      officerOnly();
      move("Awaiting contractor");
      if (!body) throw badRequest("Say what information you need");
      g = (await commit(g, { status: "Awaiting contractor", pausedAt: at, pauses: [...g.pauses, { pausedAt: at, resumedAt: null }] }, { actor: user, at, action: "info_requested" }))!;
      await addMessage(g, user, "info_request", body, await saveFiles(g, files, user, false, at), at);
      await N("information requested", `${user.name} asked for more information on ${g.number}. The SLA clock is paused until you reply.\n\n${body}`);
      break;
    }
    case "contractor_reply": {
      contractorOnly();
      if (g.status !== "Awaiting contractor") throw badRequest("No information request is open");
      if (!body) throw badRequest("Write your reply");
      const r = planResume(g, at, cal)!;
      const pauses = g.pauses.map((p) => ({ ...p }));
      const last = pauses[pauses.length - 1];
      if (last && !last.resumedAt) {
        last.resumedAt = at;
        last.amount = r.amount;
      }
      g = (await commit(g, { status: "Under review", pausedAt: null, pauses, ack: r.ack, resolve: r.resolve }, { actor: user, at, action: "contractor_replied" }))!;
      await addMessage(g, user, "contractor_reply", body, await saveFiles(g, files, user, false, at), at);
      await N("contractor replied", `${user.name} replied on ${g.number}. The clock was paused for ${formatPaused(r.amount, g.slaUnit)}; the deadline moved to ${fmtIST(g.resolve.dueAt)}.`);
      break;
    }
    case "comment": {
      if (user.role === "officer" && !isCurrentOfficer(user, g)) throw forbidden("Only the current officer can reply to the contractor. Use an internal note instead.");
      if (!body) throw badRequest("Write a comment");
      if (g.status === "Closed") throw badRequest("This grievance is closed");
      await addMessage(g, user, "comment", body, await saveFiles(g, files, user, false, at), at);
      await writeAudit({ actor: user, at, entity: "grievance", entityId: g._id, grievanceId: g._id, action: "comment", note: body.slice(0, 500) });
      await N("new comment", `${user.name}: ${body}`, [g.contractorId, g.currentOfficerId].filter((x) => !x.equals(user._id)));
      break;
    }
    case "internal_note": {
      if (user.role === "contractor") throw forbidden();
      if (!body && !files.length) throw badRequest("Write a note or attach a file");
      await addMessage(g, user, "internal_note", body, await saveFiles(g, files, user, true, at), at);
      await writeAudit({ actor: user, at, entity: "grievance", entityId: g._id, grievanceId: g._id, action: "internal_note", note: body.slice(0, 500), internal: true });
      // Officers only. The contractor is never notified about internal notes.
      const officers = g.assignments.map((a) => a.officerId).filter((x) => !x.equals(user._id));
      if (officers.length)
        await notify({ at, event: "internal_note", grievance: g, subject: `${g.number}: internal note`, body: `${user.name} added an internal note on ${g.number}.`, recipients: officers });
      break;
    }
    case "resolve": {
      officerOnly();
      move("Resolved");
      if (!body) throw badRequest("A written reply is required to resolve");
      g = (await commit(
        g,
        {
          status: "Resolved",
          resolvedAt: at,
          firstResolvedAt: g.firstResolvedAt ?? at,
          resolvedAtLevel: g.level,
          autoCloseAt: closeWindowEnd(at, cfg, cal),
          assignments: endCurrentAssignment(g.assignments, at, "resolved"),
        },
        { actor: user, at, action: "resolved" },
      ))!;
      await addMessage(g, user, "resolution", body, await saveFiles(g, files, user, false, at), at);
      await N(
        "resolved",
        `${user.name} resolved ${g.number}:\n\n${body}\n\nAccept it, or dispute it within ${cfg.reopenWindowDays} working days. With no reply it closes on its own.`,
        recipientsAll,
        "resolved",
      );
      break;
    }
    case "accept": {
      contractorOnly();
      if (g.status !== "Resolved") throw badRequest("Only a resolved grievance can be accepted");
      const rating = input.rating != null && input.rating !== 0 ? Math.round(Number(input.rating)) : null;
      if (rating != null && (rating < 1 || rating > 5)) throw badRequest("Rating must be 1 to 5");
      g = (await commit(g, { status: "Closed", closedAt: at, rating, ratingComment: body || null }, { actor: user, at, action: "closed_by_contractor" }))!;
      await addMessage(g, user, "acceptance", body || "Resolution accepted.", [], at);
      await N("closed", `${user.name} accepted the resolution. ${g.number} is closed.${rating ? ` Rating: ${rating}/5.` : ""}`);
      break;
    }
    case "rate": {
      contractorOnly();
      if (g.status !== "Closed" || g.rating != null) throw badRequest("Rating is only possible once, after closure");
      const rating = Math.round(Number(input.rating));
      if (!(rating >= 1 && rating <= 5)) throw badRequest("Rating must be 1 to 5");
      g = (await commit(g, { rating, ratingComment: body || null }, { actor: user, at, action: "rated" }))!;
      break;
    }
    case "dispute": {
      contractorOnly();
      if (!body) throw badRequest("Explain why you dispute the resolution");
      const plan = planReopen(g, at, cfg, cal);
      if ("error" in plan) throw badRequest(plan.error);
      const routedOfficer = g.routed.find((r) => r.level === plan.level);
      if (!routedOfficer) throw badRequest(`No Level ${plan.level} officer is routed for this grievance`);
      const assignee = await resolveAssignee(routedOfficer.officerId, at, cfg);
      g = (await commit(
        g,
        {
          status: "Reopened",
          level: plan.level,
          reopenCount: g.reopenCount + 1,
          resolvedAt: null,
          autoCloseAt: null,
          breached: false,
          breachedAt: null,
          currentOfficerId: assignee.officerId,
          currentOfficerName: assignee.officerName,
          resolve: { originalDueAt: plan.due, dueAt: plan.due },
          assignments: [...g.assignments, { level: plan.level, ...assignee, assignedAt: at, dueAt: plan.due, endedAt: null, outcome: null }],
        },
        { actor: user, at, action: plan.secondDisputeToL3 ? "reopened_second_dispute_to_level3" : "reopened" },
      ))!;
      await addMessage(g, user, "dispute", body, await saveFiles(g, files, user, false, at), at);
      await N(
        "reopened",
        `${user.name} disputed the resolution of ${g.number}. ${plan.secondDisputeToL3 ? "As this is the second dispute it goes straight to Level 3" : `It is back at Level ${plan.level}`} with ${assigneeLabel(assignee)}.\n\n${body}`,
        [g.contractorId, assignee.officerId],
      );
      break;
    }
    default:
      throw badRequest("Unknown action");
  }
  return g;
}

// ------------------------------------------------------------------ escalation sweep

async function applyEscalation(g: GrievanceDoc, at: Date, cfg: Config, cal: Calendar) {
  const plan = planEscalation(g, at, cfg, cal);
  if (!plan) {
    // Repair a stale denormalised due date without bumping anything else.
    const due = activeDue(g);
    if (due?.getTime() !== g.nextDueAt?.getTime()) {
      const { grievances } = await cols();
      await grievances.updateOne({ _id: g._id, version: g.version }, { $set: { nextDueAt: due } });
    }
    return null;
  }
  const key = `esc:${g._id.toHexString()}:v${g.version}`;
  const missed = plan.missed === "acknowledge" ? "acknowledgement" : "resolution";
  const casFilter = { nextDueAt: g.nextDueAt };

  if (plan.kind === "escalate") {
    const routedOfficer = g.routed.find((r) => r.level === plan.toLevel)!;
    const assignee = await resolveAssignee(routedOfficer.officerId, at, cfg);
    const prevOfficer = g.currentOfficerId;
    const next = await commit(
      g,
      {
        level: plan.toLevel,
        currentOfficerId: assignee.officerId,
        currentOfficerName: assignee.officerName,
        resolve: { originalDueAt: plan.due, dueAt: plan.due },
        assignments: [...endCurrentAssignment(g.assignments, at, "escalated"), { level: plan.toLevel, ...assignee, assignedAt: at, dueAt: plan.due, endedAt: null, outcome: null }],
      },
      { actor: "system", at, action: `escalated_to_level_${plan.toLevel}`, key, quietOnConflict: true, extraFilter: casFilter },
    );
    if (!next) return null; // another server copy already escalated it
    await notify({
      at, key, event: "escalated", grievance: next,
      subject: `${g.number} escalated to Level ${plan.toLevel}`,
      body: `The Level ${plan.fromLevel} ${missed} deadline was missed. ${g.number} has moved to Level ${plan.toLevel} and is now with ${assigneeLabel(assignee)}. New deadline: ${fmtIST(plan.due)}.`,
      recipients: [g.contractorId, prevOfficer, assignee.officerId, assignee.onBehalfOf?.officerId],
    });
    return "escalated" as const;
  }

  const next = await commit(
    g,
    { breached: true, breachedAt: at, assignments: endCurrentAssignment(g.assignments, at, "breached") },
    { actor: "system", at, action: "breached", key, quietOnConflict: true, extraFilter: casFilter },
  );
  if (!next) return null;
  const { users } = await cols();
  const admins = await users.find({ role: "admin", active: true }, { projection: { _id: 1 } }).toArray();
  await notify({
    at, key, event: "breached", grievance: next,
    subject: `${g.number} BREACHED at Level 3`,
    body: `The Level 3 deadline for ${g.number} passed without resolution. The grievance is marked Breached.`,
    recipients: [g.contractorId, g.currentOfficerId, ...admins.map((a) => a._id)],
  });
  return "breached" as const;
}

async function applyAutoClose(g: GrievanceDoc, at: Date) {
  const next = await commit(
    g,
    { status: "Closed", closedAt: at, autoClosed: true },
    { actor: "system", at, action: "auto_closed", key: `close:${g._id.toHexString()}:v${g.version}`, quietOnConflict: true, extraFilter: { status: "Resolved" } },
  );
  if (!next) return false;
  await notify({
    at, key: `close:${g._id.toHexString()}:v${g.version}`, event: "auto_closed", grievance: next,
    subject: `${g.number} closed automatically`,
    body: `No reply was received within the allowed working days after resolution, so ${g.number} has closed on its own.`,
    recipients: [g.contractorId, g.currentOfficerId],
  });
  return true;
}

export async function runSweep(at?: Date) {
  const t = at ?? (await clockNow());
  const { grievances } = await cols();
  const cfg = await getConfig();
  const cal = await getCalendar();
  const result = { escalated: 0, breached: 0, closed: 0, at: t.toISOString() };
  for (let round = 0; round < 50; round++) {
    const batch = await grievances.find({ nextDueAt: { $ne: null, $lt: t } }).sort({ nextDueAt: 1 }).limit(200).toArray();
    if (!batch.length) break;
    let changed = 0;
    for (const g of batch) {
      const r = await applyEscalation(g, t, cfg, cal);
      if (r === "escalated") result.escalated++;
      if (r === "breached") result.breached++;
      if (r) changed++;
    }
    if (!changed && batch.length < 200) break;
  }
  const toClose = await grievances.find({ status: "Resolved", autoCloseAt: { $ne: null, $lt: t } }).limit(1000).toArray();
  for (const g of toClose) if (await applyAutoClose(g, t)) result.closed++;
  return result;
}

export async function sweepOne(id: ObjectId) {
  const { grievances } = await cols();
  const t = await clockNow();
  const g = await grievances.findOne({ _id: id });
  if (!g) return;
  const cfg = await getConfig();
  const cal = await getCalendar();
  if (g.nextDueAt && g.nextDueAt < t) await applyEscalation(g, t, cfg, cal);
  else if (g.status === "Resolved" && g.autoCloseAt && g.autoCloseAt < t) await applyAutoClose(g, t);
}

/**
 * Cheap, throttled sweep run on page loads. The cron route is the main driver; this only
 * makes the demo feel instant. A lease in MongoDB stops several servers running it together.
 */
export async function maybeSweep() {
  try {
    const { settings } = await cols();
    const real = Date.now();
    const got = await settings.findOneAndUpdate(
      { _id: "sweep-lease", $or: [{ until: { $lt: real } }, { until: { $exists: false } }] },
      { $set: { until: real + 30_000 } },
      { upsert: true, returnDocument: "after" },
    );
    if (got) await runSweep();
  } catch (e) {
    if ((e as { code?: number }).code !== 11000) console.error("sweep failed", e);
  }
}
