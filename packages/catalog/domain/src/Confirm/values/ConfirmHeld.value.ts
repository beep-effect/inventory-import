/**
 * Whether the catalog's model holds a confirm of an import that no count is stored of yet. The one thing not to break:
 * an import whose confirm is still being written is never shown as one nobody confirmed.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * No confirm of the import waits to be written, or one does
 *
 * @see {@link ConfirmHeldKind.Encoded} for the input alternatives `"NotHeld"` and `"Writing"`
 * @category models
 */
export const ConfirmHeldKind = LiteralKit(["NotHeld", "Writing"]).pipe(
  $I.annotate("ConfirmHeldKind", {
    description: "No confirm of the import waits to be written, or one does"
  })
)
export type ConfirmHeldKind = typeof ConfirmHeldKind.Type
export declare namespace ConfirmHeldKind {
  /**
   * The `ConfirmHeldKind` shape as it is encoded.
   *
   * @see {@link ConfirmHeldKind} for the schema that distinguishes the cases `"NotHeld"` and `"Writing"`
   * @category models
   */
  export type Encoded = "NotHeld" | "Writing"
}

class NoConfirmHeld extends S.Opaque<NoConfirmHeld, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("NotHeld") }).pipe(
    $I.annotate("NoConfirmHeld", {
      description: "The model holds no confirm of the import whose items are still being written"
    })
  )
) {}

class ConfirmBeingWritten extends S.Opaque<ConfirmBeingWritten, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Writing") }).pipe(
    $I.annotate("ConfirmBeingWritten", {
      description: "The model took the confirm, and its items are not all written yet"
    })
  )
) {}

/**
 * Whether the model holds a confirm of an import whose items are still being written
 *
 * **Details**
 *
 * `NotHeld` also stands for an import the model has no record of. It never stands for a model that could not be read:
 * while a press waits, that read fails.
 *
 * @see {@link ConfirmHeld.Encoded} for the cases tagged `NotHeld` and `Writing`
 * @category models
 */
export const ConfirmHeld = ConfirmHeldKind.mapMembers(() => Tuple.make(NoConfirmHeld, ConfirmBeingWritten)).pipe(
  $I.annotate("ConfirmHeld", {
    description: "Whether the model holds a confirm of an import whose items are still being written"
  }),
  S.toTaggedUnion("kind")
)
export type ConfirmHeld = typeof ConfirmHeld.Type
export declare namespace ConfirmHeld {
  /**
   * The `ConfirmHeld` shape as it is encoded.
   *
   * @see {@link ConfirmHeld} for the schema that checks the cases tagged `NotHeld` and `Writing`
   * @category models
   */
  export type Encoded = { readonly kind: "NotHeld" } | { readonly kind: "Writing" }
}
