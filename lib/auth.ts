import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { ObjectId } from "mongodb";
import { cols } from "./db";
import { HttpError } from "./http";
import type { Role, SessionUser, UserDoc } from "./types";

const COOKIE = "gp_session";

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s && process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET is not set");
  return new TextEncoder().encode(s || "dev-only-secret-change-me");
}

export const hashPassword = (p: string) => bcrypt.hash(p, 10);
export const checkPassword = (p: string, h: string) => bcrypt.compare(p, h);

export function toSessionUser(u: UserDoc): SessionUser {
  return {
    id: u._id.toHexString(),
    _id: u._id,
    name: u.name,
    email: u.email,
    role: u.role,
    company: u.company ?? null,
    designation: u.designation ?? null,
  };
}

export async function login(email: string, password: string): Promise<SessionUser | null> {
  const { users } = await cols();
  const u = await users.findOne({ email: email.toLowerCase().trim() });
  if (!u || !u.active || !(await checkPassword(password, u.passwordHash))) return null;
  const token = await new SignJWT({ role: u.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(u._id.toHexString())
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 12 * 3600,
  });
  return toSessionUser(u);
}

export async function logout() {
  (await cookies()).delete(COOKIE);
}

export async function getSession(): Promise<SessionUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (!payload.sub || !ObjectId.isValid(payload.sub)) return null;
    const { users } = await cols();
    const u = await users.findOne({ _id: new ObjectId(payload.sub) });
    if (!u || !u.active) return null;
    return toSessionUser(u);
  } catch {
    return null;
  }
}

/** For API routes. */
export async function requireUser(...roles: Role[]): Promise<SessionUser> {
  const u = await getSession();
  if (!u) throw new HttpError(401, "Please sign in");
  if (roles.length && !roles.includes(u.role)) throw new HttpError(403, "Not allowed for your role");
  return u;
}

/** For server-rendered pages. */
export async function pageUser(...roles: Role[]): Promise<SessionUser> {
  const u = await getSession();
  if (!u) redirect("/login");
  if (roles.length && !roles.includes(u.role)) redirect("/grievances");
  return u;
}
