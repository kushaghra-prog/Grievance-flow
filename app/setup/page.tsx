import { redirect } from "next/navigation";
import { cols } from "@/lib/db";
import { BrandMark, CalendarIcon, GitBranchIcon, PackageIcon, UsersIcon } from "@/components/Icons";
import SetupButton from "./SetupButton";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  const { users } = await cols();
  if ((await users.estimatedDocumentCount()) > 0) redirect("/login");
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f8fb] p-6">
      <div className="card w-full max-w-xl p-8">
        <div className="mb-6 flex items-center gap-3.5">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md">
            <BrandMark className="h-6 w-6" />
          </span>
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-brand-600">Initial Provisioning</div>
            <h1 className="h1">First-time portal setup</h1>
          </div>
        </div>

        <p className="muted mb-6">
          The database is currently empty. Initialize the workspace with sample project data so you can sign in and test
          the complete grievance lifecycle immediately.
        </p>

        <div className="mb-6 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
            <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-slate-800">
              <UsersIcon className="h-4 w-4 text-brand-600" />
              Users &amp; Roles
            </div>
            <p className="text-xs text-slate-500">Admin, L1–L3 officers with alternates, and two contractor firms.</p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
            <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-slate-800">
              <PackageIcon className="h-4 w-4 text-brand-600" />
              Work Packages
            </div>
            <p className="text-xs text-slate-500">Two active highway work packages (PKG-01 and PKG-02).</p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
            <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-slate-800">
              <GitBranchIcon className="h-4 w-4 text-brand-600" />
              Routing Matrix
            </div>
            <p className="text-xs text-slate-500">Full L1–L3 routing mapped across every grievance category.</p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
            <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-slate-800">
              <CalendarIcon className="h-4 w-4 text-brand-600" />
              Holiday Calendar
            </div>
            <p className="text-xs text-slate-500">Fixed national holidays configured for IST SLA calculations.</p>
          </div>
        </div>

        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900">
          Default password for all seeded accounts is <code className="rounded bg-white px-1.5 py-0.5 font-mono font-semibold">demo1234</code>. Change passwords under{" "}
          <strong>Admin › Users</strong> before production use.
        </div>

        <SetupButton />
      </div>
    </main>
  );
}
