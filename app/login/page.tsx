import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { cols } from "@/lib/db";
import { ArrowRightIcon, BrandMark, CheckCircleIcon, ClockIcon, ShieldCheckIcon } from "@/components/Icons";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

const DEMO_ACCOUNTS = [
  { email: "admin@portal.test", role: "System Admin", detail: "Full configuration & audit access" },
  { email: "abc@contractor.test", role: "Contractor", detail: "ABC Infra Pvt Ltd · PKG-01" },
  { email: "xyz@contractor.test", role: "Contractor", detail: "XYZ Constructions · PKG-02" },
  { email: "pe1@portal.test", role: "Level 1 Officer", detail: "Package Engineer · PKG-01" },
  { email: "pe2@portal.test", role: "Level 1 Officer", detail: "Package Engineer · PKG-02" },
  { email: "ape@portal.test", role: "L1 Alternate", detail: "Leave coverage officer" },
  { email: "pd@portal.test", role: "Level 2 Officer", detail: "Project Director" },
  { email: "ce@portal.test", role: "Level 3 Officer", detail: "Chief Engineer" },
];

export default async function LoginPage() {
  if (await getSession()) redirect("/grievances");
  const { users } = await cols();
  const empty = (await users.estimatedDocumentCount()) === 0;
  if (empty) redirect("/setup");
  const demo = process.env.NODE_ENV !== "production" || process.env.ENABLE_TEST_CLOCK === "true";

  return (
    <main className="grid min-h-screen lg:grid-cols-12">
      {/* Left Brand / Executive Preview Panel */}
      <section className="relative hidden flex-col justify-between overflow-hidden bg-[#0b152a] p-10 text-white lg:col-span-5 lg:flex xl:p-14">
        <div
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              "radial-gradient(circle at 15% 20%, rgba(59,111,245,0.5), transparent 50%), radial-gradient(circle at 85% 80%, rgba(16,185,129,0.22), transparent 45%)",
          }}
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              "linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)",
            backgroundSize: "32px 32px",
          }}
        />

        <div className="relative flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg ring-1 ring-white/20">
            <BrandMark className="h-5 w-5" />
          </span>
          <div>
            <div className="text-base font-bold tracking-tight">Contractor Grievance Portal</div>
            <div className="text-xs text-slate-400">Road Works SLA &amp; Escalation Platform</div>
          </div>
        </div>

        <div className="relative my-auto space-y-6 py-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-brand-200">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            IST Working-Day SLA Engine
          </div>
          <h1 className="text-3xl font-bold leading-tight tracking-tight text-white xl:text-[2.35rem]">
            Every project grievance, tracked transparently to closure.
          </h1>
          <p className="max-w-md text-sm leading-relaxed text-slate-300">
            Automated routing by package and category, holiday-aware working-day deadlines, clock pause during information
            requests, and tiered escalation from Package Engineer to Chief Engineer.
          </p>

          {/* Mini Escalation Architecture Preview Card */}
          <div className="rounded-2xl border border-white/12 bg-white/6 p-4 backdrop-blur-md">
            <div className="mb-3 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <span>3-Tier SLA Escalation Pipeline</span>
              <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-300">Auto-tracked</span>
            </div>
            <div className="grid grid-cols-3 items-center gap-2 text-xs">
              <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                <div className="font-mono text-[10px] font-semibold text-brand-300">TIER L1</div>
                <div className="mt-0.5 font-semibold text-white">Package Eng.</div>
                <div className="mt-1 text-[10px] text-slate-400">2d ack · 7d resolve</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                <div className="font-mono text-[10px] font-semibold text-amber-300">TIER L2</div>
                <div className="mt-0.5 font-semibold text-white">Project Dir.</div>
                <div className="mt-1 text-[10px] text-slate-400">5d resolve SLA</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                <div className="font-mono text-[10px] font-semibold text-rose-300">TIER L3</div>
                <div className="mt-0.5 font-semibold text-white">Chief Eng.</div>
                <div className="mt-1 text-[10px] text-slate-400">Final 5d SLA</div>
              </div>
            </div>
          </div>

          <ul className="space-y-2.5 pt-1 text-sm text-slate-200">
            <li className="flex items-center gap-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-brand-300">
                <ClockIcon className="h-4 w-4" />
              </span>
              Automatic L1 <ArrowRightIcon className="inline h-3.5 w-3.5 text-slate-400" /> L2{" "}
              <ArrowRightIcon className="inline h-3.5 w-3.5 text-slate-400" /> L3 escalation on missed SLAs
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-emerald-300">
                <CheckCircleIcon className="h-4 w-4" />
              </span>
              Signed PDF acknowledgement letters &amp; Excel registers
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-sky-300">
                <ShieldCheckIcon className="h-4 w-4" />
              </span>
              Immutable field-level audit trail &amp; role isolation
            </li>
          </ul>
        </div>

        <div className="relative border-t border-white/10 pt-5 text-xs text-slate-400">
          Highway Infrastructure Operations · Timezone Asia/Kolkata (IST)
        </div>
      </section>

      {/* Right Login Panel */}
      <section className="flex flex-col items-center justify-center bg-[#f6f8fb] px-4 py-10 sm:px-8 lg:col-span-7">
        <div className="w-full max-w-lg space-y-6">
          <div className="flex items-center gap-3 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
              <BrandMark className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">Contractor Grievance Portal</h1>
              <p className="text-xs text-slate-500">Road project grievances, tracked to closure</p>
            </div>
          </div>

          <div className="card p-6 sm:p-8">
            <div className="mb-6">
              <h2 className="text-xl font-bold tracking-tight text-slate-900">Sign in to your workspace</h2>
              <p className="muted mt-1">Enter your registered email and password to continue.</p>
            </div>
            <LoginForm demoAccounts={demo ? DEMO_ACCOUNTS : undefined} />
          </div>
        </div>
      </section>
    </main>
  );
}
