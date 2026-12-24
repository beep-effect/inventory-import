/**
 * One press that settles several lines above the review.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { LinePick } from "./LinePick.value.ts"

/**
 * A button label and the picks that settle multiple decision lines
 *
 * **Details**
 *
 * One press that settles several lines: the words on the button, and a pick on each.
 *
 * @see {@link LinesAction.Encoded} for the `label` and `picks` fields
 * @category models
 */
export class LinesAction extends S.Opaque<LinesAction, { readonly brand: unique symbol }>()(
  S.Struct({ label: S.String, picks: S.Array(LinePick) }).pipe(
    $I.annotate("LinesAction", {
      description: "A button label and the picks that settle multiple decision lines"
    })
  )
) {}
export declare namespace LinesAction {
  /**
   * The encoded form accepted by the `LinesAction` schema, with `label`, `picks`.
   *
   * @see {@link LinesAction} for the schema that checks the `label` and `picks` fields
   * @category models
   */
  export interface Encoded {
    readonly label: string
    readonly picks: ReadonlyArray<LinePick.Encoded>
  }
}
