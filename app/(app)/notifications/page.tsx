import Link from "next/link";
import { pageUser } from "@/lib/auth";
import { cols } from "@/lib/db";
import { PageHeader, fmt } from "@/components/ui";
import { BellIcon, MailIcon } from "@/components/Icons";
import MarkAllRead from "./MarkAllRead";

export const dynamic = "force-dynamic";

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ channel?: string; all?: string }>;
}) {
  const user = await pageUser();
  const sp = await searchParams;
  const channel = sp.channel === "email" ? "email" : "in_app";
  const everyone = user.role === "admin" && sp.all === "1";
  const { outbox } = await cols();
  const list = await outbox
    .find({ ...(everyone ? {} : { userId: user._id }), channel })
    .sort({ createdAt: -1, _id: -1 })
    .limit(300)
    .toArray();

  const tab = (c: string, label: string, icon: React.ReactNode) => (
    <Link
      href={`?channel=${c}${everyone ? "&all=1" : ""}`}
      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
        channel === c ? "bg-brand-600 text-white shadow-2xs" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
      }`}
    >
      {icon}
      {label}
    </Link>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Activity & Outbox"
        title="Notifications"
        sub="Every status transition and escalation records both an in-app alert and an email outbox entry. Emails are queued locally without external dispatch."
      >
        {channel === "in_app" && !everyone ? <MarkAllRead /> : null}
      </PageHeader>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex gap-1 rounded-xl border border-slate-200/90 bg-white p-1 shadow-2xs">
          {tab("in_app", "In-app alerts", <BellIcon className="h-3.5 w-3.5" />)}
          {tab("email", "Email outbox", <MailIcon className="h-3.5 w-3.5" />)}
        </div>
        {user.role === "admin" ? (
          <Link
            href={`?channel=${channel}${everyone ? "" : "&all=1"}`}
            className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition ${
              everyone
                ? "border-brand-300 bg-brand-50 text-brand-700"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {everyone ? "Viewing everyone's (switch to mine)" : "Show everyone's outbox (admin)"}
          </Link>
        ) : null}
      </div>

      <div className="card overflow-hidden p-0">
        {list.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              {channel === "email" ? <MailIcon className="h-6 w-6" /> : <BellIcon className="h-6 w-6" />}
            </span>
            <div className="text-sm font-semibold text-slate-700">No notifications yet</div>
            <p className="mt-1 text-xs text-slate-500">Alerts for grievance submissions, replies, and escalations appear here.</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {list.map((n) => {
              const unread = channel === "in_app" && !n.read;
              return (
                <li
                  key={n._id.toHexString()}
                  className={`p-5 transition hover:bg-slate-50/70 ${unread ? "border-l-4 border-l-brand-600 bg-brand-50/45" : ""}`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold text-slate-900">
                      {unread ? <span className="inline-block h-2 w-2 rounded-full bg-brand-600" /> : null}
                      <span>{n.subject}</span>
                    </div>
                    <span className="text-xs text-slate-400 num">{fmt(n.createdAt)}</span>
                  </div>
                  {channel === "email" || everyone ? (
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span>To: <strong className="font-mono text-slate-700">{n.to}</strong></span>
                      <span className="badge bg-slate-100 text-slate-600 ring-slate-200">{n.status}</span>
                    </div>
                  ) : null}
                  <div className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">{n.body}</div>
                  {n.grievanceId ? (
                    <Link
                      href={`/grievances/${n.grievanceId.toHexString()}`}
                      className="mt-2.5 inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2.5 py-1 font-mono text-xs font-semibold text-brand-700 ring-1 ring-brand-200/80 transition hover:bg-brand-100"
                    >
                      Open {n.grievanceNumber} →
                    </Link>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
