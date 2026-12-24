/**
 * For a row that was not imported: the person who left it out, or that nobody had settled it yet. A union and its
 * cases are one value: a case is made with `DecidedBy.cases.<case>.make`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"

/**
 * A person left the row out, or nobody had settled it yet
 *
 * **Details**
 *
 * Who settled a row that was not imported: a person left it out, or nobody had settled it yet.
 *
 * @see {@link DecidedByKind.Encoded} for the input alternatives `"Person"` and `"Nobody"`
 * @see {@link DecidedBy} for the cases these tags distinguish
 * @category models
 */
export const DecidedByKind = LiteralKit(["Person", "Nobody"]).pipe(
  $I.annotate("DecidedByKind", {
    description: "A person left the row out, or nobody had settled it yet"
  })
)
export type DecidedByKind = typeof DecidedByKind.Type
export declare namespace DecidedByKind {
  /**
   * The encoded value of `DecidedByKind`, written out.
   *
   * @see {@link DecidedByKind} for the schema that distinguishes the cases `"Person"` and `"Nobody"`
   * @category models
   */
  export type Encoded = "Person" | "Nobody"
}

class DecidedByPerson extends S.Opaque<DecidedByPerson, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Person"),
    name: DisplayName.pipe(
      S.annotateKey({
        description:
          "Who left the row out: the member's name as it was then, for the screen. Not an id. Left out when no " +
          "name is recorded for the decision: the result then says so, and never names the person who confirmed"
      }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("DecidedByPerson", { description: "A person left the row out" }))
) {}

class DecidedByNobody extends S.Opaque<DecidedByNobody, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Nobody") }).pipe(
    $I.annotate("DecidedByNobody", {
      description: "Nobody had settled the row when the import was confirmed"
    })
  )
) {}

/**
 * Who left a row out, or that nobody had settled it
 *
 * **Details**
 *
 * For a row that was not imported: the person who left it out, or that nobody had settled it yet.
 *
 * @see {@link DecidedBy.Encoded} for the cases tagged `Person` and `Nobody`
 * @category models
 */
export const DecidedBy = DecidedByKind.mapMembers(() => Tuple.make(DecidedByPerson, DecidedByNobody)).pipe(
  $I.annotate("DecidedBy", { description: "Who left a row out, or that nobody had settled it" }),
  S.toTaggedUnion("kind")
)
export type DecidedBy = typeof DecidedBy.Type
export declare namespace DecidedBy {
  /**
   * `DecidedBy` on the wire.
   *
   * @see {@link DecidedBy} for the schema that checks the cases tagged `Person` and `Nobody`
   * @category models
   */
  export type Encoded = { readonly kind: "Person"; readonly name?: string } | { readonly kind: "Nobody" }
}
