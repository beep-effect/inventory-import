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
 * @see {@link LineKept.Encoded} for the input alternatives `"WithTheWrite"` and `"ByTheModel"`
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
   * @see {@link LineKept} for the schema that distinguishes the cases `"WithTheWrite"` and `"ByTheModel"`
   * @category models
   */
  export type Encoded = "WithTheWrite" | "ByTheModel"
}

/**
 * The model supplies Activity for a recorded take-back once D1 holds its press.
 *
 * **Details**
 *
 * An unrecorded take-back still writes its own line. Where an older write already stored a line,
 * Activity keeps its counts even if the model's walk disagreed.
 *
 * **Example** (A recorded take-back leaves its line to the model)
 *
 * ```ts
 * import { LineKept, takeBackLineKept } from "@inventory/catalog-domain/Import/values/LineKept.value"
 *
 * LineKept.is.ByTheModel(takeBackLineKept) // => true
 * ```
 *
 * @category constants
 */
export const takeBackLineKept: LineKept = LineKept.Enum.ByTheModel
