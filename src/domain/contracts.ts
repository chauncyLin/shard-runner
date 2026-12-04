export type Immutable<T> = T extends (...args: never[]) => unknown
  ? T
  : T extends readonly (infer Item)[]
    ? readonly Immutable<Item>[]
    : T extends object
      ? { readonly [Key in keyof T]: Immutable<T[Key]> }
      : T;

export type Result<Value, Error> =
  | Readonly<{ ok: true; value: Value }>
  | Readonly<{ ok: false; error: Error }>;

export type DomainError =
  | Readonly<{ kind: "validation"; field: string; message: string }>
  | Readonly<{ kind: "not-found"; resource: string; id: string }>
  | Readonly<{ kind: "conflict"; resource: string; message: string }>
  | Readonly<{ kind: "forbidden"; action: string; message: string }>
  | Readonly<{ kind: "unavailable"; message: string }>;

export interface Clock {
  now(): import("./identifiers.js").IsoTimestamp;
}

export interface IdGenerator {
  next(namespace: string): string;
}
