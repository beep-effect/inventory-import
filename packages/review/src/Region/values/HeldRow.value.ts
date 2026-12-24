/**
 * Describes a row withheld from import and why it was held.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { RowKey } from "../../Draft/values/RowKey.value.ts"
import { $I } from "../../internal/identity.ts"

/**
 * Who is behind a row that is not imported.
 *
 * @see {@link HeldBy.Encoded} for the input alternatives including `"Person"` and `"Nobody"`
 * @category models
 */
export const HeldBy = LiteralKit(["Person", "Nobody", "Stored"]).pipe(
  $I.annotate("HeldBy", {
    description: "Who is behind a row that is not imported."
  })
)

export type HeldBy = typeof HeldBy.Type
export declare namespace HeldBy {
  /**
   * The encoded value of `HeldBy`, written out.
   *
   * @see {@link HeldBy} for the schema that distinguishes the cases including `"Person"` and `"Nobody"`
   * @category models
   */
  export type Encoded = "Person" | "Nobody" | "Stored"
}

/**
 * A row that is not imported, with its reason
 *
 * **Details**
 *
 * The reason tells the person what they can act on.
 *
 * @see {@link HeldRow.Encoded} for fields such as `id` and `line`
 * @category models
 */
export class HeldRow extends S.Opaque<HeldRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: RowKey.pipe(S.annotateKey({ description: "The row's id" })),
    line: S.Int.pipe(S.annotateKey({ description: "The line in the file" })),
    reason: S.String.pipe(S.annotateKey({ description: "Why it is not imported, in one sentence" })),
    decidedBy: HeldBy.pipe(
      S.annotateKey({
        description:
          '"Person" for a row they left out, "Nobody" for one that still needs them or cannot be fixed here, ' +
          '"Stored" for one already in the system (`row.stored`).'
      })
    )
  }).pipe($I.annotate("HeldRow", { description: "A row that is not imported, with its reason" }))
) {}
export declare namespace HeldRow {
  /**
   * `HeldRow` as it is encoded.
   *
   * @see {@link HeldRow} for the schema that checks fields such as `id` and `line`
   * @category models
   */
  export interface Encoded {
    readonly id: RowKey.Encoded
    readonly line: number
    readonly reason: string
    readonly decidedBy: HeldBy.Encoded
  }
}
