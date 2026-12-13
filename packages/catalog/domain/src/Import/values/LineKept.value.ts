/**
 * Where a confirm's or a take-back's line of Activity is kept. The one thing not to break: every confirm and take-back
 * keeps exactly one line, and only one table is written for it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Where a confirm's or a take-back's Activity line is kept
 *
 * **Details**
 *
 * `WithTheWrite`: the write puts it in `activity`, in its own batch, as before the model kept lines: an import the
 * catalog's model has no record of, a take-back the model did not record, or a server that runs no model.
 * `ByTheModel`: the model took the press, and `ImportBatches` keeps its line in `importLineRow` once the items are
 * written; the write puts none in `activity`.
 *
 * @category models
 */
export const LineKept = LiteralKit(["WithTheWrite", "ByTheModel"]).pipe(
  $I.annotate("LineKept", { description: "Where a confirm's or a take-back's Activity line is kept" })
)
export type LineKept = typeof LineKept.Type
export declare namespace LineKept {
  /**
   * The `LineKept` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = "WithTheWrite" | "ByTheModel"
}

/**
 * Where a take-back's Activity line is kept, whoever recorded the take-back: with the write, until `EditItem`
 *
 * **When to use**
 *
 * Where a take-back the catalog's model recorded is written, and where Activity reads the model's lines: one value,
 * so the move that sends Items-page edits to the model flips both at once.
 *
 * **Details**
 *
 * `WithTheWrite` until then: an edit on the Items page reaches only D1, so the model's walk can count items D1 kept,
 * and the line states D1's counts. The model's take-back lines are kept, and not shown. Confirms are said by the
 * model's lines now.
 *
 * **Gotchas**
 *
 * Flipped to `ByTheModel`, a take-back the model recorded writes no `activity` line, and Activity shows the model's
 * line once `importBatch` holds the take-back.
 *
 * **Example** (Until EditItem, a take-back writes its own line)
 *
 * ```ts
 * import { LineKept, takeBackLineKept } from "@inventory/catalog-domain/Import/values/LineKept.value"
 *
 * LineKept.is.WithTheWrite(takeBackLineKept) // => true
 * ```
 *
 * @category constants
 */
export const takeBackLineKept: LineKept = LineKept.Enum.WithTheWrite
