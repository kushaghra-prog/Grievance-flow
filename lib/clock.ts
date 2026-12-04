/**
 * Application clock. Every deadline, escalation and timestamp uses now() from here,
 * never `new Date()` directly. In dev / demo mode an admin can shift this clock (test clock).
 * The offset lives in MongoDB so every server instance sees the same time.
 */
import { cols } from "./db";

export function testClockEnabled(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.ENABLE_TEST_CLOCK === "true";
}

let cache: { offsetMs: number; readAt: number } | null = null;
const CACHE_MS = 1000;

export async function getClockOffset(): Promise<number> {
  if (!testClockEnabled()) return 0;
  const real = Date.now();
  if (cache && real - cache.readAt < CACHE_MS) return cache.offsetMs;
  const { settings } = await cols();
  const doc = await settings.findOne({ _id: "clock" });
  const offsetMs = typeof doc?.offsetMs === "number" ? doc.offsetMs : 0;
  cache = { offsetMs, readAt: real };
  return offsetMs;
}

export async function now(): Promise<Date> {
  return new Date(Date.now() + (await getClockOffset()));
}

export async function setClock(target: Date | null): Promise<number> {
  if (!testClockEnabled()) throw new Error("Test clock is disabled in this deployment");
  const offsetMs = target ? target.getTime() - Date.now() : 0;
  const { settings } = await cols();
  await settings.updateOne({ _id: "clock" }, { $set: { offsetMs, setAt: new Date() } }, { upsert: true });
  cache = { offsetMs, readAt: Date.now() };
  return offsetMs;
}

export function resetClockCache() {
  cache = null;
}
