import { route, HttpError } from "@/lib/http";
import { seedDemo } from "@/lib/seed";

/** Only works while the database has no users, so it cannot be used to wipe or take over a live system. */
export const POST = route(async () => {
  const r = await seedDemo({ reset: false });
  if (!r.seeded) throw new HttpError(409, "Setup has already been done");
  return r;
});
