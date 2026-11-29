/**
 * For a row that was not imported: the person who left it out, or that nobody had settled it yet. A union and its
 * cases are one value, with its constructors.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { DisplayName } from "@inventory/kernel/Text"

/** Who settled a row that was not imported: a person left it out, or nobody had settled it yet. */
export const DecidedByKind = LiteralKit(["person", "nobody"]).annotate({
  identifier: "DecidedByKind",
  description: "A person left the row out, or nobody had settled it yet"
})
/** The decoded value of `DecidedByKind`. */
export type DecidedByKind = typeof DecidedByKind.Type
/** The encoded value of `DecidedByKind`, written out. */
export declare namespace DecidedByKind {
  export type Encoded = "person" | "nobody"
}

class DecidedByPerson extends S.Opaque<DecidedByPerson, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("person"),
    name: DisplayName.pipe(
      S.annotateKey({
        description:
          "Who left the row out: the member's name as it was then, for the screen. Not an id. Left out when no " +
          "name is recorded for the decision: the result then says so, and never names the person who confirmed"
      }),
      S.OptionFromOptionalKey
    )
  }).annotate({ identifier: "DecidedByPerson", description: "A person left the row out" })
) {}

class DecidedByNobody extends S.Opaque<DecidedByNobody, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("nobody") }).annotate({
    identifier: "DecidedByNobody",
    description: "Nobody had settled the row when the import was confirmed"
  })
) {}

/** For a row that was not imported: the person who left it out, or that nobody had settled it yet. */
export const DecidedBy = DecidedByKind.mapMembers(() => Tuple.make(DecidedByPerson, DecidedByNobody)).pipe(
  S.annotate({ identifier: "DecidedBy", description: "Who left a row out, or that nobody had settled it" }),
  S.toTaggedUnion("kind")
)
/** The decoded value of `DecidedBy`. */
export type DecidedBy = typeof DecidedBy.Type
/** `DecidedBy` on the wire. */
export declare namespace DecidedBy {
  export type Encoded = { readonly kind: "person"; readonly name?: string } | { readonly kind: "nobody" }
}

/** `name` left the row out; none when a person did and no name is recorded for it. */
export const decidedByPerson = (name: O.Option<DisplayName>): DecidedBy => DecidedByPerson.make({ name })
/** Nobody had settled the row. */
export const decidedByNobody: DecidedBy = DecidedByNobody.make({})
