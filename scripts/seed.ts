/**
 * Usage:  npm run seed            (only seeds an empty database)
 *         npm run seed -- --reset (wipes every collection first)
 * Reads MONGODB_URI / MONGODB_DB from .env.local or .env.
 */
import { readFileSync, existsSync } from "node:fs";

for (const f of [".env.local", ".env"]) {
  if (!existsSync(f)) continue;
  for (const line of readFileSync(f, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

async function main() {
  const { seedDemo } = await import("../lib/seed");
  const { closeDb } = await import("../lib/db");
  const res = await seedDemo({ reset: process.argv.includes("--reset") });
  console.log(res);
  await closeDb();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
