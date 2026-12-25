/**
 * Where the catalog's model holds the confirm of an import today's tables still show open. The one thing not to break:
 * a confirm is finished in today's tables only from the plan the model took, never from the review as it stands now.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { CutOffConfirm } from "./CutOffConfirm.value.ts"
import { StagedConfirmPlan } from "./StagedConfirmPlan.value.ts"

/**
 * No confirm stands in the model, one it is still writing, or one ready to be finished in today's tables
 *
 * @see {@link ConfirmHeldKind.Encoded} for the input alternatives including `"NotHeld"` and `"Writing"`
 * @category models
 */
export const ConfirmHeldKind = LiteralKit(["NotHeld", "Writing", "CutOff"]).pipe(
  $I.annotate("ConfirmHeldKind", {
    description:
      "No confirm stands in the model, one it is still writing, or one ready to be finished in today's tables"
  })
)
export type ConfirmHeldKind = typeof ConfirmHeldKind.Type
export declare namespace ConfirmHeldKind {
  /**
   * The `ConfirmHeldKind` shape as it is encoded.
   *
   * @see {@link ConfirmHeldKind} for the schema that distinguishes the cases including `"NotHeld"` and `"Writing"`
   * @category models
   */
  export type Encoded = "NotHeld" | "Writing" | "CutOff"
}

class NoConfirmHeld extends S.Opaque<NoConfirmHeld, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("NotHeld") }).pipe(
    $I.annotate("NoConfirmHeld", {
      description: "The model holds no confirm of the import that today's tables are missing, or could not be read"
    })
  )
) {}

class ConfirmBeingWritten extends S.Opaque<ConfirmBeingWritten, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Writing") }).pipe(
    $I.annotate("ConfirmBeingWritten", {
      description: "The model took the confirm and has not written its record of it yet"
    })
  )
) {}

class ConfirmCutOff extends S.Opaque<ConfirmCutOff, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("CutOff"),
    cutOff: CutOffConfirm,
    staged: StagedConfirmPlan
  }).pipe(
    $I.annotate("ConfirmCutOff", {
      description: "The model wrote its record of the confirm, and today's tables have none: it can be finished"
    })
  )
) {}

/**
 * Where the model holds the confirm of an import today's tables still show open
 *
 * **Details**
 *
 * `NotHeld` also stands for an import the model has no record of. It never stands for a model that could not be read:
 * while a press waits, that read fails.
 *
 * @see {@link ConfirmHeld.Encoded} for the cases tagged `NotHeld` and `Writing` among others
 * @category models
 */
export const ConfirmHeld = ConfirmHeldKind.mapMembers(() =>
  Tuple.make(NoConfirmHeld, ConfirmBeingWritten, ConfirmCutOff)
).pipe(
  $I.annotate("ConfirmHeld", {
    description: "Where the model holds the confirm of an import today's tables still show open"
  }),
  S.toTaggedUnion("kind")
)
export type ConfirmHeld = typeof ConfirmHeld.Type
export declare namespace ConfirmHeld {
  /**
   * The `ConfirmHeld` shape as it is encoded.
   *
   * @see {@link ConfirmHeld} for the schema that checks the cases tagged `NotHeld` and `Writing` among others
   * @category models
   */
  export type Encoded =
    | { readonly kind: "NotHeld" }
    | { readonly kind: "Writing" }
    | {
        readonly kind: "CutOff"
        readonly cutOff: CutOffConfirm.Encoded
        readonly staged: StagedConfirmPlan.Encoded
      }
}
