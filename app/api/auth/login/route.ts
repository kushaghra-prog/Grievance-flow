import { login } from "@/lib/auth";
import { HttpError, readJson, route } from "@/lib/http";

export const POST = route(async (req) => {
  const { email, password } = await readJson<{ email?: string; password?: string }>(req);
  const u = await login(email ?? "", password ?? "");
  if (!u) throw new HttpError(401, "Wrong email or password");
  return { ok: true, role: u.role };
});
