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
