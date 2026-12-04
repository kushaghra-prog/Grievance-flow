import { requireUser } from "@/lib/auth";
import { route } from "@/lib/http";
import { registerWorkbook } from "@/lib/exporters";
import { now } from "@/lib/clock";
import { istDateKey } from "@/lib/workcal";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const user = await requireUser();
  const buf = await registerWorkbook(user);
  return new Response(new Uint8Array(buf), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="grievance-register-${istDateKey(await now())}.xlsx"`,
    },
  });
});
