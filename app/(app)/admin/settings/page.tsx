import { pageUser } from "@/lib/auth";
import { getConfig } from "@/lib/config";
import { PageHeader } from "@/components/ui";
import SettingsForm from "./SettingsForm";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  await pageUser("admin");
  const cfg = await getConfig();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        eyebrow="SLA & Policy Configuration"
        title="Settings"
        sub="Enable workflow variants and tune working-day thresholds. Changes apply to grievances created or acted on going forward."
      />
      <SettingsForm initial={cfg} />
    </div>
  );
}
