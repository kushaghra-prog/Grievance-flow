import { pageUser } from "@/lib/auth";
import { cols } from "@/lib/db";
import { CATEGORIES } from "@/lib/types";
import { LevelBadge, PageHeader, fmt } from "@/components/ui";
import { AdminForm } from "@/components/AdminForm";

export const dynamic = "force-dynamic";

export default async function RoutingPage() {
  await pageUser("admin");
  const { routing, packages, users } = await cols();
  const [rows, pkgs, officers] = await Promise.all([
    routing.find().toArray(),
    packages.find({ active: true }).sort({ code: 1 }).toArray(),
    users.find({ role: { $in: ["officer", "admin"] }, active: true }).sort({ name: 1 }).toArray(),
  ]);
  const name = (id: unknown) => officers.find((o) => String(o._id) === String(id))?.name ?? "(inactive)";
  const off = officers.map((o) => ({ value: o._id.toHexString(), label: `${o.name}${o.designation ? ` — ${o.designation}` : ""}` }));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Escalation Matrix"
        title="Routing table"
        sub="Package + category determines the assigned officer at each escalation level. Updates apply to new grievances only."
      />

      <section className="card">
        <h2 className="h2 mb-4">Configure routing rule</h2>
        <AdminForm
          url="/api/admin/routing"
          method="PUT"
          submitLabel="Save routing"
          cols={5}
          reset={false}
          fields={[
            {
              name: "packageId",
              label: "Package",
              type: "select",
              required: true,
              options: pkgs.map((p) => ({ value: p._id.toHexString(), label: p.code })),
            },
            {
              name: "category",
              label: "Category",
              type: "select",
              required: true,
              options: [{ value: "*", label: "All categories" }, ...CATEGORIES.map((c) => ({ value: c, label: c }))],
            },
            { name: "level1", label: "Level 1 (Package Eng.)", type: "select", required: true, options: off },
            { name: "level2", label: "Level 2 (Project Dir.)", type: "select", required: true, options: off },
            { name: "level3", label: "Level 3 (Chief Eng.)", type: "select", required: true, options: off },
          ]}
        />
      </section>

      {pkgs.map((p) => (
        <section key={p._id.toHexString()} className="card overflow-hidden p-0">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">{p.code}</span>
              <span className="font-semibold text-slate-900">{p.name}</span>
            </div>
            <span className="text-xs font-medium text-slate-500">{p.company}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>
                    <span className="inline-flex items-center gap-1.5">
                      <LevelBadge level={1} /> Package Engineer
                    </span>
                  </th>
                  <th>
                    <span className="inline-flex items-center gap-1.5">
                      <LevelBadge level={2} /> Project Director
                    </span>
                  </th>
                  <th>
                    <span className="inline-flex items-center gap-1.5">
                      <LevelBadge level={3} /> Chief Engineer
                    </span>
                  </th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {CATEGORIES.map((c) => {
                  const r = rows.find((x) => x.packageId.equals(p._id) && x.category === c);
                  return (
                    <tr key={c} className="hover:bg-slate-50/70">
                      <td className="font-medium text-slate-800">{c}</td>
                      {r ? (
                        <>
                          <td className="text-slate-700">{name(r.level1)}</td>
                          <td className="text-slate-700">{name(r.level2)}</td>
                          <td className="text-slate-700">{name(r.level3)}</td>
                          <td className="text-xs text-slate-400 num">{fmt(r.updatedAt)}</td>
                        </>
                      ) : (
                        <td colSpan={4}>
                          <span className="badge bg-red-50 text-red-700 ring-red-200">
                            Not configured — contractors cannot submit this category yet
                          </span>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
