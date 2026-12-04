import type { ObjectId } from "mongodb";

export const CATEGORIES = [
  "Payment delay",
  "RFI or inspection delay",
  "Drawing approval delay",
  "Land or site hindrance",
  "Utility shifting",
  "Extension of time",
  "Other",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const STATUSES = [
  "Submitted",
  "Acknowledged",
  "Under review",
  "Awaiting contractor",
  "Resolved",
  "Closed",
  "Reopened",
] as const;
export type Status = (typeof STATUSES)[number];

export type Role = "contractor" | "officer" | "admin";
export type Level = 1 | 2 | 3;
export type SlaUnit = "days" | "hours";

export interface UserDoc {
  _id: ObjectId;
  email: string;
  name: string;
  role: Role;
  company?: string | null; // contractor company
  designation?: string | null; // e.g. Package Engineer, Project Director
  alternateId?: ObjectId | null; // Variant D: default alternate while on leave
  passwordHash: string;
  active: boolean;
  createdAt: Date;
}

export interface PackageDoc {
  _id: ObjectId;
  code: string;
  name: string;
  company: string; // contractor company working on this package
  active: boolean;
}

export interface RoutingDoc {
  _id: ObjectId;
  packageId: ObjectId;
  category: Category;
  level1: ObjectId;
  level2: ObjectId;
  level3: ObjectId;
  updatedAt: Date;
}

export interface HolidayDoc {
  _id: ObjectId;
  date: string; // YYYY-MM-DD (IST)
  name: string;
}

export interface LeaveDoc {
  _id: ObjectId;
  officerId: ObjectId;
  from: string; // YYYY-MM-DD inclusive
  to: string; // YYYY-MM-DD inclusive
  alternateId: ObjectId;
  reason?: string;
}

export interface Deadline {
  originalDueAt: Date;
  dueAt: Date;
}

export interface Assignment {
  level: Level;
  officerId: ObjectId;
  officerName: string;
  /** Variant D: set when the routed officer was on leave and an alternate took it */
  onBehalfOf?: { officerId: ObjectId; officerName: string } | null;
  assignedAt: Date;
  dueAt: Date | null;
  endedAt?: Date | null;
  outcome?: "escalated" | "resolved" | "breached" | null;
}

export interface Pause {
  pausedAt: Date;
  resumedAt?: Date | null;
  amount?: number; // working days (or working minutes in hours mode)
}

export interface GrievanceDoc {
  _id: ObjectId;
  number: string;
  contractorId: ObjectId;
  contractorName: string;
  company: string;
  packageId: ObjectId;
  packageCode: string;
  packageName: string;
  category: Category;
  subject: string;
  description: string;
  amount: number | null;
  reference: string | null;
  status: Status;
  level: Level;
  /** Officers routed at creation time for each level. Routing-table edits never change these. */
  routed: { level: Level; officerId: ObjectId; officerName: string }[];
  currentOfficerId: ObjectId;
  currentOfficerName: string;
  assignments: Assignment[];
  slaUnit: SlaUnit;
  ack: Deadline | null; // Level 1 acknowledgement deadline
  resolve: Deadline; // resolution deadline at the current level
  /** Denormalised: the deadline that is currently running, or null when the clock is stopped. */
  nextDueAt: Date | null;
  pausedAt: Date | null;
  pauses: Pause[];
  acknowledgedAt: Date | null;
  breached: boolean;
  breachedAt: Date | null;
  resolvedAt: Date | null;
  firstResolvedAt: Date | null;
  resolvedAtLevel: Level | null;
  autoCloseAt: Date | null;
  closedAt: Date | null;
  autoClosed: boolean;
  reopenCount: number;
  rating: number | null;
  ratingComment: string | null;
  linkedGrievanceIds: ObjectId[];
  createdAt: Date;
  updatedAt: Date;
  version: number;
}

export type MessageKind =
  | "comment"
  | "info_request"
  | "contractor_reply"
  | "internal_note"
  | "resolution"
  | "dispute"
  | "acceptance"
  | "linked_submission";

export interface MessageDoc {
  _id: ObjectId;
  grievanceId: ObjectId;
  authorId: ObjectId;
  authorName: string;
  authorRole: Role;
  kind: MessageKind;
  internal: boolean;
  body: string;
  attachmentIds: ObjectId[];
  createdAt: Date;
}

export interface AttachmentDoc {
  _id: ObjectId;
  grievanceId: ObjectId;
  filename: string;
  contentType: string;
  size: number;
  data: import("mongodb").Binary;
  internal: boolean;
  uploadedBy: ObjectId;
  uploadedByName: string;
  uploadedAt: Date;
}

export interface OutboxDoc {
  _id: ObjectId;
  key?: string;
  userId: ObjectId;
  to: string;
  channel: "email" | "in_app";
  event: string;
  subject: string;
  body: string;
  grievanceId?: ObjectId | null;
  grievanceNumber?: string | null;
  createdAt: Date;
  read: boolean;
  status: "queued" | "sent";
}

export interface AuditDoc {
  _id: ObjectId;
  key?: string;
  at: Date;
  actorId: ObjectId | null;
  actorName: string;
  actorRole: Role | "system";
  entity: string;
  entityId: string;
  grievanceId?: ObjectId | null;
  action: string;
  field: string | null;
  oldValue: unknown;
  newValue: unknown;
  internal: boolean;
}

export interface Config {
  variants: { A: boolean; B: boolean; C: boolean; D: boolean };
  sla: { l1Ack: number; l1Resolve: number; l2: number; l3: number; reopenL3: number };
  amountThreshold: number; // Variant A, in rupees
  autoCloseDays: number;
  reopenWindowDays: number;
  duplicateWindowDays: number;
}

export const DEFAULT_CONFIG: Config = {
  variants: { A: false, B: false, C: false, D: false },
  sla: { l1Ack: 2, l1Resolve: 7, l2: 5, l3: 5, reopenL3: 3 },
  amountThreshold: 25_00_000,
  autoCloseDays: 10,
  reopenWindowDays: 10,
  duplicateWindowDays: 30,
};

export interface SessionUser {
  id: string;
  _id: ObjectId;
  name: string;
  email: string;
  role: Role;
  company: string | null;
  designation: string | null;
}
