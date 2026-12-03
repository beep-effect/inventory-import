/**
 * The schema kinds this repository annotates, each built fresh, and what `$I.annotate` does to the keys each owns:
 * the keys the source owns, the keys Effect's own rebuild already owns, and the keys the composer's copy carries
 * over. Read by `runtime.test.ts`; nothing here asserts.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Predicate from "effect/Predicate"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

/** A key of an own property, as `Reflect.ownKeys` gives it, written as text so a symbol can be compared. */
export const keyText = (key: PropertyKey): string => (Predicate.isSymbol(key) ? key.toString() : String(key))

/** Every own key of a value, as text, sorted. */
export const ownKeyTexts = (value: object): ReadonlyArray<string> =>
  A.sort(A.map(Reflect.ownKeys(value), keyText), (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0))

/** One kind of schema, built fresh on each call so no test sees another's lazily cached `make`. */
export interface Kind {
  readonly name: string
  readonly build: () => S.Top
}

class Member extends S.Class<Member, { readonly brand: unique symbol }>("census/Member")(
  { name: S.String },
  { description: "A member" }
) {}

/** A tagged union of two structs, the way the repository writes one. */
const taggedUnion = (): S.Top =>
  S.Union([S.TaggedStruct("A", { a: S.Finite }), S.TaggedStruct("B", { b: S.String })]).pipe(S.toTaggedUnion("_tag"))

/** Every kind the task names, and Effect's own `S.Class` beside them. */
export const kinds: ReadonlyArray<Kind> = [
  { name: "LiteralKit", build: () => LiteralKit(["a", "b"]) },
  { name: "S.Literals", build: () => S.Literals(["a", "b"]) },
  { name: "S.Literal", build: () => S.Literal("a") },
  { name: "S.Struct", build: () => S.Struct({ a: S.Finite }) },
  { name: "S.TaggedStruct", build: () => S.TaggedStruct("A", { a: S.Finite }) },
  { name: "S.Union", build: () => S.Union([S.String, S.Finite]) },
  { name: "S.toTaggedUnion", build: taggedUnion },
  { name: "S.Array", build: () => S.Array(S.String) },
  { name: "S.Tuple", build: () => S.Tuple([S.String, S.Finite]) },
  { name: "S.Record", build: () => S.Record(S.String, S.Finite) },
  { name: "S.brand", build: () => S.String.pipe(S.brand("Code")) },
  { name: "decodeTo (FiniteFromString)", build: () => S.FiniteFromString },
  { name: "S.suspend", build: () => S.suspend(() => S.String) },
  {
    name: "S.declare",
    build: () => S.declare((u: unknown): u is Uint8Array => u instanceof Uint8Array)
  },
  { name: "S.TemplateLiteral", build: () => S.TemplateLiteral(["a-", S.Finite]) },
  { name: "S.Option", build: () => S.Option(S.String) },
  { name: "S.Redacted", build: () => S.Redacted(S.String) },
  { name: "S.DateTimeUtc", build: () => S.DateTimeUtc },
  { name: "S.optional", build: () => S.optional(S.String) },
  { name: "S.NullOr", build: () => S.NullOr(S.String) },
  { name: "S.Class", build: () => Member }
]

/**
 * The keys the composer's copy in `../../Identity.ts` carries over for one source, given the list it skips and the
 * rebuilt schema before the copy: `carried(protocol, source, rebuilt)`, or `carried(source, rebuilt)(protocol)`.
 */
export const carried: {
  (source: object, rebuilt: object): (protocol: ReadonlyArray<PropertyKey>) => ReadonlyArray<string>
  (protocol: ReadonlyArray<PropertyKey>, source: object, rebuilt: object): ReadonlyArray<string>
} = dual(
  3,
  (protocol: ReadonlyArray<PropertyKey>, source: object, rebuilt: object): ReadonlyArray<string> =>
    A.map(
      A.filter(
        Reflect.ownKeys(source),
        (key) => !A.contains(protocol, key) && Reflect.getOwnPropertyDescriptor(rebuilt, key) === undefined
      ),
      keyText
    )
)
