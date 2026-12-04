import { pageUser } from "@/lib/auth";
import { getClockOffset, now, testClockEnabled } from "@/lib/clock";
import { PageHeader } from "@/components/ui";
import ClockControls from "./ClockControls";

export const dynamic = "force-dynamic";

export default async function ClockPage() {
  await pageUser("admin");
  if (!testClockEnabled()) {
    return (
      <div className="card max-w-xl">
        <h1 className="h2 mb-2">Test clock is disabled</h1>
        <p className="muted">
          This deployment runs on real wall-clock time. Set{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">ENABLE_TEST_CLOCK=true</code> in the environment to
          enable time-travel simulation for demos.
        </p>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        eyebrow="Demo & Simulation"
        title="Test clock"
        sub="Shift the server's clock for all users and workers. Every time shift immediately triggers the SLA escalation sweep."
      />
      <ClockControls initialNow={(await now()).toISOString()} initialOffset={await getClockOffset()} />
    </div>
  );
}
