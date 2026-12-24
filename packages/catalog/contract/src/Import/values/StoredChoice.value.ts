/**
 * For a row whose SKU is stored with other values: keep the stored item, replace it, or not said yet. A union and
 * its cases are one value: a case is made with `StoredChoice.cases.<case>.make`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * undecided: the person has not said. Keep: the stored item stays and the row is skipped. Replace: the file's row replaces it
 *
 * **Details**
 *
 * What to do with a row whose SKU is stored with other values.
 *
 * @see {@link StoredChoiceKind.Encoded} for the input alternatives including `"Undecided"` and `"Keep"`
 * @category models
 */
export const StoredChoiceKind = LiteralKit(["Undecided", "Keep", "Replace"]).pipe(
  $I.annotate("StoredChoiceKind", {
    description:
      "undecided: the person has not said. Keep: the stored item stays and the row is skipped. Replace: the file's row replaces it"
  })
)
export type StoredChoiceKind = typeof StoredChoiceKind.Type
export declare namespace StoredChoiceKind {
  /**
   * The encoded value of `StoredChoiceKind`, written out.
   *
   * @see {@link StoredChoiceKind} for the schema that distinguishes the cases including `"Undecided"` and `"Keep"`
   * @category models
   */
  export type Encoded = "Undecided" | "Keep" | "Replace"
}

class StoredUndecided extends S.Opaque<StoredUndecided, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Undecided") }).pipe(
    $I.annotate("StoredUndecided", {
      description: "The person has not said what happens to the stored item"
    })
  )
) {}

class StoredKeep extends S.Opaque<StoredKeep, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Keep") }).pipe(
    $I.annotate("StoredKeep", {
      description: "The stored item stays; the row is skipped"
    })
  )
) {}

class StoredReplace extends S.Opaque<StoredReplace, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Replace") }).pipe(
    $I.annotate("StoredReplace", {
      description: "The file's row replaces the stored item"
    })
  )
) {}

/**
 * What to do with a row whose SKU is stored with other values
 *
 * **Details**
 *
 * For a row whose SKU is stored with other values: keep the stored item, replace it, or not said yet.
 *
 * @see {@link StoredChoice.Encoded} for the cases tagged `Undecided` and `Keep` among others
 * @category models
 */
export const StoredChoice = StoredChoiceKind.mapMembers(() =>
  Tuple.make(StoredUndecided, StoredKeep, StoredReplace)
).pipe(
  $I.annotate("StoredChoice", {
    description: "What to do with a row whose SKU is stored with other values"
  }),
  S.toTaggedUnion("kind")
)
export type StoredChoice = typeof StoredChoice.Type
export declare namespace StoredChoice {
  /**
   * The choice as it is encoded, discriminated by kind.
   *
   * @see {@link StoredChoice} for the schema that checks the cases tagged `Undecided` and `Keep` among others
   * @category models
   */
  export type Encoded = { readonly kind: "Undecided" } | { readonly kind: "Keep" } | { readonly kind: "Replace" }
}
