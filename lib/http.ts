import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";

export class HttpError extends Error {
  constructor(public status: number, message: string, public extra?: Record<string, unknown>) {
    super(message);
  }
}

export const notFound = (what = "Not found") => new HttpError(404, what);
export const forbidden = (what = "Forbidden") => new HttpError(403, what);
export const badRequest = (what: string) => new HttpError(400, what);
export const conflict = (what: string, extra?: Record<string, unknown>) => new HttpError(409, what, extra);

export function oid(id: string | undefined | null): ObjectId {
  if (!id || !ObjectId.isValid(id)) throw notFound();
  return new ObjectId(id);
}

type Handler<C> = (req: Request, ctx: C) => Promise<Response | unknown>;

/** Wrap a route handler: JSON by default, HttpError -> status code. */
export function route<C = unknown>(fn: Handler<C>) {
  return async (req: Request, ctx: C) => {
    try {
      const out = await fn(req, ctx);
      if (out instanceof Response) return out;
      return NextResponse.json(out ?? { ok: true });
    } catch (e) {
      if (e instanceof HttpError) {
        return NextResponse.json({ error: e.message, ...(e.extra ?? {}) }, { status: e.status });
      }
      console.error(e);
      return NextResponse.json({ error: "Server error" }, { status: 500 });
    }
  };
}

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw badRequest("Invalid JSON body");
  }
}

export function str(v: unknown, field: string, { required = true, max = 5000 } = {}): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (required && !s) throw badRequest(`${field} is required`);
  if (s.length > max) throw badRequest(`${field} is too long (max ${max})`);
  return s;
}
