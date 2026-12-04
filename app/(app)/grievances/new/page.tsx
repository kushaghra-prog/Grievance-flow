import Link from "next/link";
import { pageUser } from "@/lib/auth";
import { cols } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { CATEGORIES } from "@/lib/types";
import { PageHeader } from "@/components/ui";
import { ArrowLeftIcon } from "@/components/Icons";
import NewGrievanceForm from "./NewGrievanceForm";

export const dynamic = "force-dynamic";

export default async function NewGrievancePage() {
  const user = await pageUser("contractor");
  const { packages } = await cols();
  const pkgs = await packages.find({ company: user.company ?? "", active: true }).sort({ code: 1 }).toArray();
  const cfg = await getConfig();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        eyebrow={user.company ?? "New Submission"}
        title="Raise a grievance"
        sub={`Level 1 must acknowledge within ${cfg.sla.l1Ack} and resolve within ${cfg.sla.l1Resolve} working days.`}
      >
        <Link href="/grievances" className="btn-secondary">
          <ArrowLeftIcon className="h-4 w-4" />
          Back to list
        </Link>
      </PageHeader>
      <NewGrievanceForm
        packages={pkgs.map((p) => ({ id: p._id.toHexString(), label: `${p.code} — ${p.name}` }))}
        categories={[...CATEGORIES]}
        variantA={cfg.variants.A ? cfg.amountThreshold : null}
      />
    </div>
  );
}
