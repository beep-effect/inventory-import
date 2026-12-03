/**
 * For a row whose SKU is stored with other values: keep the stored item, replace it, or not said yet. A union and
 * its cases are one value: a case is made with `StoredChoice.cases.<case>.make`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

/** What to do with a row whose SKU is stored with other values. */
export const StoredChoiceKind = LiteralKit(["Undecided", "Keep", "Replace"]).annotate({
  identifier: "StoredChoiceKind",
  description:
    "undecided: the person has not said. Keep: the stored item stays and the row is skipped. Replace: the file's row replaces it"
})
/** The decoded value of `StoredChoiceKind`. */
export type StoredChoiceKind = typeof StoredChoiceKind.Type
/** The encoded value of `StoredChoiceKind`, written out. */
export declare namespace StoredChoiceKind {
  export type Encoded = "Undecided" | "Keep" | "Replace"
}

class StoredUndecided extends S.Opaque<StoredUndecided, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Undecided") }).annotate({
    identifier: "StoredUndecided",
    description: "The person has not said what happens to the stored item"
  })
) {}

class StoredKeep extends S.Opaque<StoredKeep, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Keep") }).annotate({
    identifier: "StoredKeep",
    description: "The stored item stays; the row is skipped"
  })
) {}

class StoredReplace extends S.Opaque<StoredReplace, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Replace") }).annotate({
    identifier: "StoredReplace",
    description: "The file's row replaces the stored item"
  })
) {}

/** For a row whose SKU is stored with other values: keep the stored item, replace it, or not said yet. */
export const StoredChoice = StoredChoiceKind.mapMembers(() =>
  Tuple.make(StoredUndecided, StoredKeep, StoredReplace)
).pipe(
  S.annotate({
    identifier: "StoredChoice",
    description: "What to do with a row whose SKU is stored with other values"
  }),
  S.toTaggedUnion("kind")
)
/** The decoded value of `StoredChoice`. */
export type StoredChoice = typeof StoredChoice.Type
