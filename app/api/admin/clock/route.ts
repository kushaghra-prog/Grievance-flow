import { requireUser } from "@/lib/auth";
import { badRequest, HttpError, readJson, route } from "@/lib/http";
import { getClockOffset, now, setClock, testClockEnabled } from "@/lib/clock";
import { runSweep } from "@/lib/grievances";
import { writeAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  await requireUser("admin");
  return { enabled: testClockEnabled(), now: (await now()).toISOString(), offsetMs: await getClockOffset(), realNow: new Date().toISOString() };
});

/**
 * Body: { set: ISO string } | { addMinutes: number } | { reset: true }.
 * Runs the escalation sweep straight away so the panel sees the effect.
 */
export const POST = route(async (req) => {
  const admin = await requireUser("admin");
  if (!testClockEnabled()) throw new HttpError(403, "The test clock is disabled on this deployment (set ENABLE_TEST_CLOCK=true)");
  const b = await readJson<{ set?: string; addMinutes?: number; reset?: boolean }>(req);
  const before = await now();
  let target: Date | null;
  if (b.reset) target = null;
  else if (b.set) {
    target = new Date(b.set);
    if (isNaN(target.getTime())) throw badRequest("Invalid date");
  } else if (typeof b.addMinutes === "number" && Number.isFinite(b.addMinutes)) {
    target = new Date(before.getTime() + b.addMinutes * 60_000);
  } else throw badRequest("Nothing to do");
  await setClock(target);
  const after = await now();
  await writeAudit({ actor: admin, at: after, entity: "clock", entityId: "clock", action: "test_clock_changed", before: { now: before }, after: { now: after } });
  const sweep = await runSweep(after);
  return { now: after.toISOString(), sweep };
});
