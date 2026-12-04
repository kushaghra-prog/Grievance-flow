import Link from "next/link";
import type { Filter } from "mongodb";
import { pageUser } from "@/lib/auth";
import { cols } from "@/lib/db";
import type { AuditDoc } from "@/lib/types";
import { PageHeader, fmt } from "@/components/ui";

export const dynamic = "force-dynamic";

const PAGE = 100;

const show = (v: unknown) => {
  if (v === null || v === undefined) return "—";
  if (v instanceof Date) return fmt(v);
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
};

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ entity?: string; page?: string }> }) {
  await pageUser("admin");
  const sp = await searchParams;
  const page = Math.max(0, Number(sp.page ?? 0) || 0);
  const { audit } = await cols();
  const filter: Filter<AuditDoc> = sp.entity ? { entity: sp.entity } : {};
  const [rows, total, entities] = await Promise.all([
    audit.find(filter).sort({ at: -1, _id: -1 }).skip(page * PAGE).limit(PAGE).toArray(),
    audit.countDocuments(filter),
    audit.distinct("entity"),
  ]);
  const link = (p: Record<string, string>) =>
    "?" + new URLSearchParams({ ...(sp.entity ? { entity: sp.entity } : {}), ...p }).toString();

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Compliance & Forensics"
        title="Audit log"
        sub={`Immutable record of every change: actor, entity, previous value, and new value. ${total.toLocaleString("en-IN")} total entries.`}
      />

      <div className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200/90 bg-white p-1 shadow-2xs">
        <Link
          href="?"
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
            !sp.entity ? "bg-brand-600 text-white shadow-2xs" : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          All
        </Link>
        {entities.map((e) => (
          <Link
            key={e}
            href={`?entity=${e}`}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
              sp.entity === e ? "bg-brand-600 text-white shadow-2xs" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {e}
          </Link>
        ))}
      </div>

      <div className="card overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>When (IST)</th>
                <th>Actor</th>
                <th>Entity</th>
                <th>Action</th>
                <th>Field</th>
                <th>Previous</th>
                <th>New</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-slate-400">
                    No audit entries found.
                  </td>
                </tr>
              ) : null}
              {rows.map((r) => (
                <tr key={r._id.toHexString()} className={r.internal ? "bg-amber-50/60" : "hover:bg-slate-50/70"}>
                  <td className="whitespace-nowrap text-xs text-slate-500 num">{fmt(r.at)}</td>
                  <td className="text-xs">
                    <div className="font-medium text-slate-800">{r.actorName}</div>
                    <div className="text-[11px] capitalize text-slate-400">{r.actorRole}</div>
                  </td>
                  <td className="text-xs">
                    {r.grievanceId ? (
                      <Link
                        className="font-medium text-brand-700 hover:underline"
                        href={`/grievances/${r.grievanceId.toHexString()}`}
                      >
                        {r.entity}
                      </Link>
                    ) : (
                      <span className="capitalize text-slate-600">{r.entity}</span>
                    )}
                  </td>
                  <td className="text-xs font-medium text-slate-700">{r.action}</td>
                  <td className="font-mono text-xs text-slate-500">{r.field ?? "—"}</td>
                  <td className="max-w-[16rem] break-words text-xs text-slate-400">{r.field ? show(r.oldValue) : ""}</td>
                  <td className="max-w-[16rem] break-words text-xs text-slate-800">{show(r.newValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-500 num">
          Page {page + 1} · showing up to {PAGE} entries
        </span>
        <div className="flex gap-2">
          {page > 0 ? (
            <Link className="btn-secondary btn-sm" href={link({ page: String(page - 1) })}>
              ← Newer
            </Link>
          ) : null}
          {(page + 1) * PAGE < total ? (
            <Link className="btn-secondary btn-sm" href={link({ page: String(page + 1) })}>
              Older →
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}
