import { pageUser } from "@/lib/auth";
import { cols } from "@/lib/db";
import { Avatar, PageHeader } from "@/components/ui";
import { AdminForm, ApiButton } from "@/components/AdminForm";
import UserEditor from "./UserEditor";

export const dynamic = "force-dynamic";

const ROLE_BADGE: Record<string, string> = {
  admin: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  officer: "bg-sky-50 text-sky-700 ring-sky-200",
  contractor: "bg-slate-100 text-slate-700 ring-slate-200",
};

export default async function UsersPage() {
  await pageUser("admin");
  const { users } = await cols();
  const list = await users.find({}, { projection: { passwordHash: 0 } }).sort({ role: 1, name: 1 }).toArray();
  const officers = list.filter((u) => u.role !== "contractor" && u.active);
  const nameOf = (id: unknown) => list.find((u) => String(u._id) === String(id))?.name ?? "—";
  const officerOptions = officers.map((o) => ({ value: o._id.toHexString(), label: o.name }));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Access & Directory"
        title="Users"
        sub="Contractors only view grievances belonging to their company. Officers can be paired with an alternate for leave coverage (Variant D)."
      />

      <section className="card">
        <h2 className="h2 mb-4">Add user</h2>
        <AdminForm
          url="/api/admin/users"
          submitLabel="Add user"
          fields={[
            { name: "name", label: "Full name", required: true },
            { name: "email", label: "Email", type: "email", required: true },
            { name: "password", label: "Password", type: "password", required: true },
            {
              name: "role",
              label: "Role",
              type: "select",
              required: true,
              options: [
                { value: "contractor", label: "Contractor" },
                { value: "officer", label: "Officer" },
                { value: "admin", label: "Admin" },
              ],
            },
            { name: "company", label: "Company (contractors)", placeholder: "e.g. ABC Infra Pvt Ltd" },
            { name: "designation", label: "Designation (officers)", placeholder: "e.g. Package Engineer" },
            { name: "alternateId", label: "Alternate (officers)", type: "select", options: officerOptions },
          ]}
        />
      </section>

      <section className="card overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>User</th>
                <th>Email</th>
                <th>Role</th>
                <th>Company / Designation</th>
                <th>Leave alternate</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {list.map((u) => (
                <tr key={u._id.toHexString()} className={`hover:bg-slate-50/70 ${u.active ? "" : "opacity-55"}`}>
                  <td>
                    <div className="flex items-center gap-2.5">
                      <Avatar name={u.name} tone={u.role === "admin" ? "brand" : "slate"} />
                      <span className="font-semibold text-slate-900">{u.name}</span>
                    </div>
                  </td>
                  <td className="font-mono text-xs text-slate-600">{u.email}</td>
                  <td>
                    <span className={`badge capitalize ${ROLE_BADGE[u.role] ?? "bg-slate-100 text-slate-700 ring-slate-200"}`}>
                      {u.role}
                    </span>
                  </td>
                  <td className="text-xs text-slate-600">{u.role === "contractor" ? u.company : u.designation ?? "—"}</td>
                  <td className="text-xs text-slate-600">{u.alternateId ? nameOf(u.alternateId) : "—"}</td>
                  <td>
                    {u.active ? (
                      <span className="badge bg-emerald-50 text-emerald-700 ring-emerald-200">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        Active
                      </span>
                    ) : (
                      <span className="badge bg-slate-100 text-slate-600 ring-slate-200">Inactive</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap text-right">
                    <div className="inline-flex gap-1.5">
                      <UserEditor
                        id={u._id.toHexString()}
                        initial={{
                          name: u.name,
                          designation: u.designation ?? "",
                          company: u.company ?? "",
                          alternateId: u.alternateId?.toHexString() ?? "",
                        }}
                        officers={officerOptions.filter((o) => o.value !== u._id.toHexString())}
                        role={u.role}
                      />
                      <ApiButton
                        url={`/api/admin/users/${u._id.toHexString()}`}
                        method="PATCH"
                        body={{ active: !u.active }}
                        label={u.active ? "Deactivate" : "Activate"}
                      />
                    </div>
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
