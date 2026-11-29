/**
 * For a row whose SKU is stored with other values: keep the stored item, replace it, or not said yet. A union and
 * its cases are one value, with its constructors.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

/** What to do with a row whose SKU is stored with other values. */
export const StoredChoiceKind = LiteralKit(["undecided", "keep", "replace"]).annotate({
  identifier: "StoredChoiceKind",
  description:
    "undecided: the person has not said. keep: the stored item stays and the row is skipped. replace: the file's row replaces it"
})
/** The decoded value of `StoredChoiceKind`. */
export type StoredChoiceKind = typeof StoredChoiceKind.Type
/** The encoded value of `StoredChoiceKind`, written out. */
export declare namespace StoredChoiceKind {
  export type Encoded = "undecided" | "keep" | "replace"
}

class StoredUndecided extends S.Opaque<StoredUndecided, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("undecided") }).annotate({
    identifier: "StoredUndecided",
    description: "The person has not said what happens to the stored item"
  })
) {}

class StoredKeep extends S.Opaque<StoredKeep, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("keep") }).annotate({
    identifier: "StoredKeep",
    description: "The stored item stays; the row is skipped"
  })
) {}

class StoredReplace extends S.Opaque<StoredReplace, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("replace") }).annotate({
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

/** The person has not said. */
export const storedUndecided: StoredChoice = StoredUndecided.make({})
/** The stored item stays. */
export const storedKeep: StoredChoice = StoredKeep.make({})
/** The file's row replaces it. */
export const storedReplace: StoredChoice = StoredReplace.make({})
