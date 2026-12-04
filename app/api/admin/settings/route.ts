import { requireUser } from "@/lib/auth";
import { badRequest, readJson, route } from "@/lib/http";
import { getConfig, saveConfig } from "@/lib/config";
import { writeAudit } from "@/lib/audit";
import { now } from "@/lib/clock";
import type { Config } from "@/lib/types";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  await requireUser("admin");
  return getConfig();
});

export const PUT = route(async (req) => {
  const admin = await requireUser("admin");
  const b = await readJson<Config>(req);
  const before = await getConfig();
  const posInt = (v: unknown, name: string) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1 || n > 365) throw badRequest(`${name} must be a whole number from 1 to 365`);
    return n;
  };
  const cfg: Config = {
    variants: { A: !!b.variants?.A, B: !!b.variants?.B, C: !!b.variants?.C, D: !!b.variants?.D },
    sla: {
      l1Ack: posInt(b.sla?.l1Ack, "L1 acknowledge"),
      l1Resolve: posInt(b.sla?.l1Resolve, "L1 resolve"),
      l2: posInt(b.sla?.l2, "L2"),
      l3: posInt(b.sla?.l3, "L3"),
      reopenL3: posInt(b.sla?.reopenL3, "Second-dispute L3"),
    },
    amountThreshold: Math.max(0, Number(b.amountThreshold) || before.amountThreshold),
    autoCloseDays: posInt(b.autoCloseDays, "Auto-close"),
    reopenWindowDays: posInt(b.reopenWindowDays, "Reopen window"),
    duplicateWindowDays: posInt(b.duplicateWindowDays, "Duplicate window"),
  };
  await saveConfig(cfg);
  const flat = (c: Config) => ({ ...c.variants, ...Object.fromEntries(Object.entries(c.sla).map(([k, v]) => [`sla.${k}`, v])), amountThreshold: c.amountThreshold, autoCloseDays: c.autoCloseDays, reopenWindowDays: c.reopenWindowDays, duplicateWindowDays: c.duplicateWindowDays });
  await writeAudit({ actor: admin, at: await now(), entity: "settings", entityId: "config", action: "settings_updated", before: flat(before), after: flat(cfg) });
  return cfg;
});
