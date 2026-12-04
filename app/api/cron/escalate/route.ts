import { timingSafeEqual } from "node:crypto";
import { getSession } from "@/lib/auth";
import { HttpError, route } from "@/lib/http";
import { runSweep } from "@/lib/grievances";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/**
 * Escalation + auto-close sweep. Called by:
 *  - Vercel Cron (vercel.json) with "Authorization: Bearer $CRON_SECRET"
 *  - the GitHub Actions workflow in .github/workflows/escalation-cron.yml (every 5 minutes)
 *  - an admin from the Test clock screen
 * Safe to call any number of times, from any number of servers at once: every change is a
 * compare-and-set on the grievance's version, so each escalation is applied exactly once.
 */
async function handler(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  const okSecret = Boolean(secret && safeEqual(auth, `Bearer ${secret}`));
  if (!okSecret) {
    const u = await getSession();
    if (!u || u.role !== "admin") throw new HttpError(401, "Unauthorized");
  }
  return runSweep();
}

export const GET = route(handler);
export const POST = route(handler);
