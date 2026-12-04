import { pageUser } from "@/lib/auth";
import { cols } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { AdminForm, ApiButton } from "@/components/AdminForm";

export const dynamic = "force-dynamic";

export default async function PackagesPage() {
  await pageUser("admin");
  const { packages, users } = await cols();
  const list = await packages.find().sort({ code: 1 }).toArray();
  const companies = (await users.distinct("company", { role: "contractor" })).filter(Boolean) as string[];
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Contract Structure"
        title="Packages"
        sub="Each package maps to one contractor company. Configure routing rules after adding a new package."
      />
      <section className="card">
        <h2 className="h2 mb-4">Add package</h2>
        <AdminForm
          url="/api/admin/packages"
          submitLabel="Add package"
          fields={[
            { name: "code", label: "Package code", required: true, placeholder: "PKG-03" },
            { name: "name", label: "Package name", required: true, placeholder: "NH-48 Km 88–130" },
            {
              name: "company",
              label: "Contractor company",
              type: "select",
              required: true,
              options: companies.map((c) => ({ value: c, label: c })),
            },
          ]}
        />
      </section>
      <section className="card overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Package Name</th>
                <th>Contractor Company</th>
                <th>Status</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {list.map((p) => (
                <tr key={p._id.toHexString()} className="hover:bg-slate-50/70">
                  <td>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">
                      {p.code}
                    </span>
                  </td>
                  <td className="font-medium text-slate-900">{p.name}</td>
                  <td className="text-slate-600">{p.company}</td>
                  <td>
                    {p.active ? (
                      <span className="badge bg-emerald-50 text-emerald-700 ring-emerald-200">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        Active
                      </span>
                    ) : (
                      <span className="badge bg-slate-100 text-slate-600 ring-slate-200">Inactive</span>
                    )}
                  </td>
                  <td className="text-right">
                    <ApiButton
                      url={`/api/admin/packages/${p._id.toHexString()}`}
                      method="PATCH"
                      body={{ active: !p.active }}
                      label={p.active ? "Deactivate" : "Activate"}
                    />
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
