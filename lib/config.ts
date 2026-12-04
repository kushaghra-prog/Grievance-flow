import { cols } from "./db";
import { DEFAULT_CONFIG, type Config } from "./types";
import { makeCalendar, type Calendar } from "./workcal";

export async function getConfig(): Promise<Config> {
  const { settings } = await cols();
  const doc = (await settings.findOne({ _id: "config" })) as Partial<Config> | null;
  return {
    ...DEFAULT_CONFIG,
    ...(doc ?? {}),
    variants: { ...DEFAULT_CONFIG.variants, ...(doc?.variants ?? {}) },
    sla: { ...DEFAULT_CONFIG.sla, ...(doc?.sla ?? {}) },
  };
}

export async function saveConfig(cfg: Config) {
  const { settings } = await cols();
  await settings.updateOne({ _id: "config" }, { $set: { ...cfg } }, { upsert: true });
}

export async function getCalendar(): Promise<Calendar> {
  const { holidays } = await cols();
  const list = await holidays.find({}, { projection: { date: 1 } }).toArray();
  return makeCalendar(list.map((h) => h.date));
}
