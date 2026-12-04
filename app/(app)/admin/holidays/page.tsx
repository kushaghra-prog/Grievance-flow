import { pageUser } from "@/lib/auth";
import { cols } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { AdminForm, ApiButton } from "@/components/AdminForm";

export const dynamic = "force-dynamic";

export default async function HolidaysPage() {
  await pageUser("admin");
  const { holidays } = await cols();
  const list = await holidays.find().sort({ date: 1 }).toArray();
  const day = (d: string) =>
    new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", {
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Work Calendar"
        title="Holidays"
        sub="Working-day calculations automatically skip Sundays, 2nd & 4th Saturdays, and every holiday listed below."
      />
      <section className="card">
        <h2 className="h2 mb-4">Add holiday</h2>
        <AdminForm
          url="/api/admin/holidays"
          submitLabel="Add holiday"
          cols={3}
          fields={[
            { name: "date", label: "Date (IST)", type: "date", required: true },
            { name: "name", label: "Holiday name", required: true, placeholder: "Diwali" },
          ]}
        />
      </section>
      <section className="card overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Holiday</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {list.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-10 text-center text-sm text-slate-400">
                    No holidays configured.
                  </td>
                </tr>
              ) : null}
              {list.map((h) => (
                <tr key={h._id.toHexString()} className="hover:bg-slate-50/70">
                  <td className="whitespace-nowrap font-medium text-slate-800 num">{day(h.date)}</td>
                  <td className="text-slate-700">{h.name}</td>
                  <td className="text-right">
                    <ApiButton
                      url={`/api/admin/holidays?id=${h._id.toHexString()}`}
                      method="DELETE"
                      label="Remove"
                      confirm={`Remove ${h.name}?`}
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
