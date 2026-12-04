import { pageUser } from "@/lib/auth";
import { cols } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { PageHeader } from "@/components/ui";
import { AdminForm, ApiButton } from "@/components/AdminForm";
import { AlertTriangleIcon } from "@/components/Icons";

export const dynamic = "force-dynamic";

export default async function LeavesPage() {
  await pageUser("admin");
  const { leaves, users } = await cols();
  const [list, officers, cfg] = await Promise.all([
    leaves.find().sort({ from: -1 }).toArray(),
    users.find({ role: { $in: ["officer", "admin"] }, active: true }).sort({ name: 1 }).toArray(),
    getConfig(),
  ]);
  const name = (id: unknown) => officers.find((o) => String(o._id) === String(id))?.name ?? "—";
  const opts = officers.map((o) => ({ value: o._id.toHexString(), label: o.name }));
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Continuity & Alternates"
        title="Officer leave"
        sub="Grievances arriving or escalating while an officer is on leave route to their named alternate, with both names recorded in history."
      />
      {!cfg.variants.D ? (
        <div className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
          <AlertTriangleIcon className="h-4 w-4 text-amber-600 shrink-0" />
          Variant D is currently disabled in Settings — leave entries are saved but not applied during routing.
        </div>
      ) : null}
      <section className="card">
        <h2 className="h2 mb-4">Record officer leave</h2>
        <AdminForm
          url="/api/admin/leaves"
          submitLabel="Record leave"
          cols={5}
          fields={[
            { name: "officerId", label: "Officer", type: "select", required: true, options: opts },
            { name: "from", label: "From", type: "date", required: true },
            { name: "to", label: "To (inclusive)", type: "date", required: true },
            { name: "alternateId", label: "Alternate", type: "select", required: true, options: opts },
            { name: "reason", label: "Reason" },
          ]}
        />
      </section>
      <section className="card overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Officer</th>
                <th>From</th>
                <th>To</th>
                <th>Covering alternate</th>
                <th>Reason</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {list.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-400">
                    No leave periods recorded.
                  </td>
                </tr>
              ) : null}
              {list.map((l) => (
                <tr key={l._id.toHexString()} className="hover:bg-slate-50/70">
                  <td className="font-medium text-slate-900">{name(l.officerId)}</td>
                  <td className="font-mono text-xs text-slate-600">{l.from}</td>
                  <td className="font-mono text-xs text-slate-600">{l.to}</td>
                  <td className="font-medium text-brand-700">{name(l.alternateId)}</td>
                  <td className="text-xs text-slate-500">{l.reason || "—"}</td>
                  <td className="text-right">
                    <ApiButton url={`/api/admin/leaves?id=${l._id.toHexString()}`} method="DELETE" label="Remove" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
