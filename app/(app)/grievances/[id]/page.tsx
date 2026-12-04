import Link from "next/link";
import { ObjectId } from "mongodb";
import { notFound } from "next/navigation";
import { pageUser } from "@/lib/auth";
import { now } from "@/lib/clock";
import { getConfig } from "@/lib/config";
import { isCurrentOfficer, listAttachments, listHistory, listMessages, loadVisible, sweepOne } from "@/lib/grievances";
import { activeDeadlineKind } from "@/lib/sla";
import { formatPaused } from "@/lib/workcal";
import { Avatar, BreachedBadge, DueChip, LevelBadge, StatusBadge, fmt, rupees } from "@/components/ui";
import { ArrowLeftIcon, CheckCircleIcon, ClockIcon, DownloadIcon, LockIcon, PaperclipIcon } from "@/components/Icons";
import { CopyBadge, PrintCaseButton } from "@/components/ActionWidgets";
import ActionPanel from "./ActionPanel";

export const dynamic = "force-dynamic";

const KIND_LABEL: Record<string, string> = {
  comment: "Comment",
  info_request: "Information requested",
  contractor_reply: "Contractor reply",
  internal_note: "Internal note",
  resolution: "Resolution",
  dispute: "Dispute",
  acceptance: "Accepted",
  linked_submission: "Linked submission",
};

const ACTION_LABEL: Record<string, string> = {
  created: "Submitted",
  acknowledged: "Acknowledged",
  under_review: "Moved to Under review",
  info_requested: "Asked contractor for information (clock paused)",
  contractor_replied: "Contractor replied (clock resumed)",
  resolved: "Resolved",
  closed_by_contractor: "Closed: contractor accepted",
  auto_closed: "Closed automatically",
  reopened: "Reopened by contractor",
  reopened_second_dispute_to_level3: "Second dispute: sent straight to Level 3",
  escalated_to_level_2: "Escalated to Level 2",
  escalated_to_level_3: "Escalated to Level 3",
  breached: "Marked Breached",
  comment: "Comment added",
  internal_note: "Internal note added",
  linked_submission: "Linked submission added",
  rated: "Rated",
};

const showVal = (v: unknown) => {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) return fmt(v);
  if (v instanceof Date) return fmt(v);
  if (typeof v === "boolean") return v ? "Yes" : "No";
  return String(v);
};

export default async function GrievancePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = await pageUser();
  const { id } = await params;
  const sp = await searchParams;
  if (!ObjectId.isValid(id)) notFound();
  const _id = new ObjectId(id);
  try {
    await loadVisible(user, _id);
  } catch {
    notFound();
  }
  await sweepOne(_id);
  const g = await loadVisible(user, _id);
  const [messages, attachments, history, cfg, t] = await Promise.all([
    listMessages(user, g),
    listAttachments(user, g),
    listHistory(user, g),
    getConfig(),
    now(),
  ]);
  const kind = activeDeadlineKind(g);
  const nowIso = t.toISOString();
  const isStaff = user.role !== "contractor";
  const files = new Map(attachments.map((a) => [a._id.toHexString(), a]));
  const msgFileIds = new Set(messages.flatMap((m) => m.attachmentIds.map((x) => x.toHexString())));
  const topFiles = attachments.filter((a) => !msgFileIds.has(a._id.toHexString()));

  const levels = [
    { lv: 1, title: "Level 1", role: "Package Engineer" },
    { lv: 2, title: "Level 2", role: "Project Director" },
    { lv: 3, title: "Level 3", role: "Chief Engineer" },
  ];

  return (
    <div className="space-y-6">
      {sp.created ? (
        <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircleIcon className="h-5 w-5 text-emerald-600 shrink-0" />
          Grievance <span className="font-mono font-bold">{g.number}</span> has been submitted and routed.
        </div>
      ) : null}
      {sp.linked ? (
        <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircleIcon className="h-5 w-5 text-emerald-600 shrink-0" />
          Your submission was linked to existing grievance <span className="font-mono font-bold">{g.number}</span>.
        </div>
      ) : null}

      {/* Hero Header Card */}
      <section className="card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <CopyBadge text={g.number} />
              <StatusBadge status={g.status} />
              <LevelBadge level={g.level} />
              {g.breached ? <BreachedBadge /> : null}
              {g.reopenCount ? (
                <span className="badge bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-200">Reopened ×{g.reopenCount}</span>
              ) : null}
            </div>
            <h1 className="h1">{g.subject}</h1>
            <p className="text-sm text-slate-500">
              <span className="font-medium text-slate-700">{g.category}</span> · {g.packageCode} ({g.packageName}) · {g.company}
            </p>
          </div>
          <div className="no-print flex flex-wrap gap-2">
            <PrintCaseButton />
            {g.acknowledgedAt ? (
              <a className="btn-secondary" href={`/api/grievances/${id}/ack-letter`}>
                <DownloadIcon className="h-4 w-4 text-slate-500" />
                Ack letter (PDF)
              </a>
            ) : null}
            <Link href="/grievances" className="btn-secondary">
              <ArrowLeftIcon className="h-4 w-4" />
              Back
            </Link>
          </div>
        </div>

        {/* 3-Tier Escalation Stepper */}
        <div className="mt-6 grid gap-3 border-t border-slate-100 pt-5 sm:grid-cols-3">
          {levels.map((step) => {
            const active = g.level === step.lv;
            const passed = g.level > step.lv;
            const assign = g.assignments.find((a) => a.level === step.lv);
            return (
              <div
                key={step.lv}
                className={`rounded-xl border px-3.5 py-2.5 transition ${
                  active
                    ? "border-brand-300 bg-brand-50/70 ring-1 ring-brand-200"
                    : passed
                      ? "border-slate-200 bg-slate-50/70"
                      : "border-slate-200/70 bg-white opacity-60"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-bold uppercase tracking-wider ${active ? "text-brand-700" : "text-slate-500"}`}>
                    {step.title} · {step.role}
                  </span>
                  {active ? (
                    <span className="h-2 w-2 rounded-full bg-brand-600" />
                  ) : passed ? (
                    <span className="text-[11px] font-medium text-slate-400">Passed</span>
                  ) : null}
                </div>
                <div className="mt-1 truncate text-xs font-medium text-slate-700">
                  {assign ? assign.officerName : "Not assigned"}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main Column */}
        <div className="space-y-6 lg:col-span-2">
          {/* Details & Description */}
          <section className="card space-y-5">
            <dl className="grid gap-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="label">Raised by</dt>
                <dd className="font-medium text-slate-900">{g.contractorName}</dd>
              </div>
              <div>
                <dt className="label">Raised on</dt>
                <dd className="font-medium text-slate-900 num">{fmt(g.createdAt)} IST</dd>
              </div>
              <div>
                <dt className="label">Amount involved</dt>
                <dd className="font-semibold text-slate-900 num">{rupees(g.amount)}</dd>
              </div>
              <div>
                <dt className="label">Reference</dt>
                <dd className="font-mono text-xs font-medium text-slate-700">{g.reference ?? "—"}</dd>
              </div>
              <div>
                <dt className="label">Currently with</dt>
                <dd className="font-medium text-slate-900">
                  {g.currentOfficerName} <span className="text-slate-500">(L{g.level})</span>
                </dd>
              </div>
              <div>
                <dt className="label">SLA mode</dt>
                <dd className="text-slate-700">{g.slaUnit === "hours" ? "Working hours (09:30–18:00)" : "Working days"}</dd>
              </div>
            </dl>

            <div className="border-t border-slate-100 pt-5">
              <div className="label mb-2">Grievance description</div>
              <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{g.description}</div>
            </div>

            {topFiles.length ? (
              <div className="border-t border-slate-100 pt-4">
                <div className="label mb-2">Submitted attachments</div>
                <div className="flex flex-wrap gap-2">
                  {topFiles.map((a) => (
                    <FileChip key={a._id.toHexString()} a={a} />
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          {/* Conversation */}
          <section className="card">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="h2">Conversation &amp; Updates</h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 num">
                {messages.length} {messages.length === 1 ? "entry" : "entries"}
              </span>
            </div>
            {messages.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-8 text-center text-sm text-slate-400">
                No conversation entries yet.
              </div>
            ) : null}
            <ol className="space-y-3.5">
              {messages.map((m) => {
                const isContractor = m.authorRole === "contractor";
                const cardStyle = m.internal
                  ? "border-amber-200 bg-amber-50/75"
                  : m.kind === "resolution"
                    ? "border-emerald-200 bg-emerald-50/60"
                    : m.kind === "dispute"
                      ? "border-red-200 bg-red-50/60"
                      : isContractor
                        ? "border-sky-200/80 bg-sky-50/60"
                        : "border-slate-200 bg-slate-50/80";

                return (
                  <li key={m._id.toHexString()} className={`rounded-2xl border p-4 text-sm ${cardStyle}`}>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={m.authorName} tone={isContractor ? "brand" : "slate"} />
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900">{m.authorName}</span>
                          <span
                            className={`badge text-[11px] ${
                              m.internal
                                ? "bg-amber-100 text-amber-900 ring-amber-300"
                                : "bg-white text-slate-600 ring-slate-200"
                            }`}
                          >
                            {m.internal ? (
                              <>
                                <LockIcon className="h-3 w-3" />
                                Internal note · officers only
                              </>
                            ) : (
                              KIND_LABEL[m.kind]
                            )}
                          </span>
                        </div>
                      </div>
                      <span className="text-xs text-slate-400 num">{fmt(m.createdAt)}</span>
                    </div>
                    {m.body ? <div className="whitespace-pre-wrap pl-9 leading-relaxed text-slate-700">{m.body}</div> : null}
                    {m.attachmentIds.length ? (
                      <div className="mt-3 flex flex-wrap gap-2 pl-9">
                        {m.attachmentIds
                          .map((fid) => files.get(fid.toHexString()))
                          .filter(Boolean)
                          .map((a) => (
                            <FileChip key={a!._id.toHexString()} a={a!} />
                          ))}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </section>

          <ActionPanel
            id={id}
            role={user.role}
            status={g.status}
            canAct={isCurrentOfficer(user, g)}
            reopenCount={g.reopenCount}
            variantC={cfg.variants.C}
            hasRating={g.rating != null}
            closeBy={g.autoCloseAt?.toISOString() ?? null}
          />

          {/* Audit History */}
          <section className="card overflow-hidden p-0">
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="h2">Audit History</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>When (IST)</th>
                    <th>Actor</th>
                    <th>Event</th>
                    <th>Field</th>
                    <th>Previous</th>
                    <th>New</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((h) => (
                    <tr key={h._id.toHexString()} className={h.internal ? "bg-amber-50/60" : ""}>
                      <td className="whitespace-nowrap text-xs text-slate-500 num">{fmt(h.at)}</td>
                      <td className="text-xs font-medium text-slate-800">{h.actorName}</td>
                      <td className="text-xs text-slate-700">{ACTION_LABEL[h.action] ?? h.action}</td>
                      <td className="font-mono text-xs text-slate-500">{h.field ?? "—"}</td>
                      <td className="text-xs text-slate-400">{h.field ? showVal(h.oldValue) : ""}</td>
                      <td className="max-w-xs text-xs font-medium text-slate-700">{showVal(h.newValue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Right Sidebar */}
        <aside className="space-y-6">
          <section className="card space-y-4">
            <h2 className="h2">SLA &amp; Deadlines</h2>
            <div
              className={`rounded-xl border p-3.5 ${
                g.pausedAt
                  ? "border-amber-200 bg-amber-50"
                  : g.breached
                    ? "border-red-200 bg-red-50"
                    : kind
                      ? "border-brand-200 bg-brand-50/60"
                      : "border-slate-200 bg-slate-50"
              }`}
            >
              <div className="label mb-1 flex items-center gap-1.5">
                <ClockIcon className="h-3.5 w-3.5" />
                Clock status
              </div>
              {g.pausedAt ? (
                <div className="text-sm font-medium text-amber-800">
                  Paused since <span className="num">{fmt(g.pausedAt)}</span>, awaiting contractor reply
                </div>
              ) : kind ? (
                <div className="space-y-1 text-sm">
                  <div className="font-medium text-slate-800">
                    Running: <span className="font-semibold capitalize">{kind}</span> deadline
                  </div>
                  <DueChip due={g.nextDueAt?.toISOString() ?? null} now={nowIso} />
                </div>
              ) : g.breached ? (
                <div className="text-sm font-semibold text-red-700">Stopped: Level 3 deadline breached on {fmt(g.breachedAt)}</div>
              ) : (
                <div className="text-sm font-medium text-slate-600">Stopped ({g.status})</div>
              )}
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200/80">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">Milestone</th>
                    <th className="px-3 py-2 text-left font-semibold">Original</th>
                    <th className="px-3 py-2 text-left font-semibold">Current</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {g.ack ? (
                    <tr>
                      <td className="px-3 py-2.5 font-medium text-slate-600">L1 acknowledge</td>
                      <td className="px-3 py-2.5 text-slate-500 num">{fmt(g.ack.originalDueAt)}</td>
                      <td className="px-3 py-2.5 font-medium text-slate-800 num">
                        {fmt(g.ack.dueAt)}
                        {g.acknowledgedAt ? <div className="mt-0.5 text-[11px] text-emerald-700">Done {fmt(g.acknowledgedAt)}</div> : null}
                      </td>
                    </tr>
                  ) : null}
                  <tr>
                    <td className="px-3 py-2.5 font-medium text-slate-600">L{g.level} resolve</td>
                    <td className="px-3 py-2.5 text-slate-500 num">{fmt(g.resolve.originalDueAt)}</td>
                    <td
                      className={`px-3 py-2.5 font-medium num ${
                        g.resolve.dueAt.getTime() !== g.resolve.originalDueAt.getTime() ? "text-amber-700" : "text-slate-800"
                      }`}
                    >
                      {fmt(g.resolve.dueAt)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {g.pauses.length ? (
              <div className="border-t border-slate-100 pt-3 text-xs">
                <div className="label">Clock pauses</div>
                <ul className="space-y-1.5 text-slate-600">
                  {g.pauses.map((p, i) => (
                    <li key={i} className="rounded-lg bg-slate-50 px-2.5 py-1.5 num">
                      {fmt(p.pausedAt)} → {p.resumedAt ? fmt(p.resumedAt) : "still paused"}
                      {p.amount != null ? <span className="block text-[11px] text-slate-500">Deadline shifted +{formatPaused(p.amount, g.slaUnit)}</span> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {g.status === "Resolved" && g.autoCloseAt ? (
              <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
                Auto-closes after <strong className="num">{fmt(g.autoCloseAt)}</strong> if contractor does not respond.
              </p>
            ) : null}

            {g.rating ? (
              <div className="border-t border-slate-100 pt-3">
                <div className="label">Contractor satisfaction</div>
                <div className="text-lg tracking-wider text-amber-500">
                  {"★".repeat(g.rating)}
                  <span className="text-slate-300">{"★".repeat(5 - g.rating)}</span>
                </div>
                {g.ratingComment ? <p className="mt-1 text-xs italic text-slate-500">“{g.ratingComment}”</p> : null}
              </div>
            ) : null}
          </section>

          <section className="card">
            <h2 className="h2 mb-4">Officer Chain</h2>
            <ol className="relative space-y-4 border-l-2 border-slate-200 pl-4 text-sm">
              {g.assignments.map((a, i) => (
                <li key={i} className="relative">
                  <span
                    className={`absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-white ${
                      !a.outcome ? "bg-brand-600" : a.outcome === "resolved" ? "bg-emerald-500" : "bg-red-500"
                    }`}
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    <LevelBadge level={a.level} />
                    <span className="font-semibold text-slate-900">{a.officerName}</span>
                  </div>
                  {a.onBehalfOf ? (
                    <div className="mt-1 text-xs font-medium text-amber-700">
                      Alternate for {a.onBehalfOf.officerName} (on leave)
                    </div>
                  ) : null}
                  <div className="mt-1 text-xs text-slate-500 num">
                    Assigned {fmt(a.assignedAt)}
                    {a.dueAt ? ` · due ${fmt(a.dueAt)}` : ""}
                  </div>
                  {a.outcome ? (
                    <div
                      className={`mt-1 text-xs font-semibold ${
                        a.outcome === "resolved" ? "text-emerald-700" : "text-red-700"
                      }`}
                    >
                      {a.outcome === "resolved"
                        ? "Resolved"
                        : a.outcome === "escalated"
                          ? "Missed deadline → escalated"
                          : "Missed deadline → breached"}{" "}
                      <span className="font-normal num">({fmt(a.endedAt)})</span>
                    </div>
                  ) : (
                    <div className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-700">
                      <span className="h-1.5 w-1.5 rounded-full bg-brand-600" />
                      Currently handling
                    </div>
                  )}
                </li>
              ))}
            </ol>
            {isStaff ? (
              <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <div className="label mb-1">Initial routing snapshot</div>
                {g.routed.map((r) => `L${r.level}: ${r.officerName}`).join(" · ")}
              </div>
            ) : null}
          </section>
        </aside>
      </div>
    </div>
  );
}

function FileChip({ a }: { a: { _id: ObjectId; filename: string; size: number; internal: boolean } }) {
  return (
    <a
      href={`/api/attachments/${a._id.toHexString()}`}
      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium ring-1 transition hover:shadow-2xs ${
        a.internal
          ? "bg-amber-50 text-amber-900 ring-amber-300 hover:bg-amber-100"
          : "bg-white text-slate-700 ring-slate-200 hover:border-slate-300 hover:bg-slate-50"
      }`}
    >
      <PaperclipIcon className="h-3.5 w-3.5 text-slate-400" />
      <span>{a.filename}</span>
      <span className="text-slate-400 num">({Math.max(1, Math.round(a.size / 1024))} KB)</span>
      {a.internal ? <LockIcon className="h-3 w-3 text-amber-700" /> : null}
    </a>
  );
}
