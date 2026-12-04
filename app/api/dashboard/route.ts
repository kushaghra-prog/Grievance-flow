import { requireUser } from "@/lib/auth";
import { route } from "@/lib/http";
import { dashboardStats } from "@/lib/stats";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const user = await requireUser("officer", "admin");
  return dashboardStats(user);
});
