/** Turn Mongo documents into plain JSON (ObjectId -> hex string, Date -> ISO string) for the client. */
export function plain<T>(x: T): Plain<T> {
  return JSON.parse(JSON.stringify(x));
}

type Primitive = string | number | boolean | null | undefined;
export type Plain<T> = T extends Primitive
  ? T
  : T extends Date
    ? string
    : T extends { toHexString(): string }
      ? string
      : T extends Array<infer U>
        ? Plain<U>[]
        : T extends object
          ? { [K in keyof T]: Plain<T[K]> }
          : T;
