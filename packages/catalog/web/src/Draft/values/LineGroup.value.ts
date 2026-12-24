/**
 * The lines above the review that ask the same.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Asked } from "./Asked.value.ts"
import { LineAction } from "./LineAction.value.ts"
import { LinesAction } from "./LinesAction.value.ts"

/**
 * Decision lines that ask the same question and their bulk choices
 *
 * **Details**
 *
 * The lines that ask the same: what they ask, each as it is said, and the presses that settle many.
 *
 * @see {@link LineGroup.Encoded} for fields such as `asked` and `lines`
 * @category models
 */
export class LineGroup extends S.Opaque<LineGroup, { readonly brand: unique symbol }>()(
  S.Struct({
    asked: Asked,
    lines: S.Array(S.Struct({ rowId: S.String, text: S.String, actions: S.Array(LineAction) })),
    all: S.Array(LinesAction)
  }).pipe(
    $I.annotate("LineGroup", {
      description: "Decision lines that ask the same question and their bulk choices"
    })
  )
) {}
export declare namespace LineGroup {
  /**
   * The encoded form accepted by the `LineGroup` schema.
   *
   * @see {@link LineGroup} for the schema that checks fields such as `asked` and `lines`
   * @category models
   */
  export interface Encoded {
    readonly asked: Asked.Encoded
    readonly lines: ReadonlyArray<{
      readonly rowId: string
      readonly text: string
      readonly actions: ReadonlyArray<LineAction.Encoded>
    }>
    readonly all: ReadonlyArray<LinesAction.Encoded>
  }
}
