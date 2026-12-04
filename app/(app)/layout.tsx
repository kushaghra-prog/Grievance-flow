import { pageUser } from "@/lib/auth";
import { cols } from "@/lib/db";
import { getClockOffset, now, testClockEnabled } from "@/lib/clock";
import { getConfig } from "@/lib/config";
import { maybeSweep } from "@/lib/grievances";
import { fmt } from "@/components/ui";
import AppShell from "@/components/AppShell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await pageUser();
  await maybeSweep();
  const { outbox } = await cols();
  const [unread, offset, t, config] = await Promise.all([
    outbox.countDocuments({ userId: user._id, channel: "in_app", read: false }),
    getClockOffset(),
    now(),
    getConfig(),
  ]);

  const subtitle = user.role === "contractor" ? user.company ?? "Contractor" : user.designation ?? user.role;

  return (
    <AppShell
      user={{ name: user.name, role: user.role, subtitle }}
      unread={unread}
      testClockEnabled={testClockEnabled()}
      clockOffset={offset}
      nowIst={fmt(t)}
      config={config}
    >
      {children}
    </AppShell>
  );
}
