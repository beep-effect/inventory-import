/**
 * `HeldRow`, as `ReviewRegion.schema.ts` and `internal/schema/vocabulary.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { RowKey } from "../../Draft/values/RowKey.value.ts"
import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("ReviewRegion")

/** Who is behind a row that is not imported. */
export const HeldBy = LiteralKit(["Person", "Nobody", "Stored"]).pipe(
  $I.annoteSchema("HeldBy", {
    description:
      "person: they left the row out. nobody: it still needs them or cannot be fixed here. stored: already in the " +
      "system."
  })
)

/** The decoded value of `HeldBy`. */
export type HeldBy = typeof HeldBy.Type
/** The encoded value of `HeldBy`, written out. */
export declare namespace HeldBy {
  export type Encoded = "Person" | "Nobody" | "Stored"
}

/** A row that is not imported, with the reason a person can act on. */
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
  }).pipe($I.annoteSchema("HeldRow", { description: "A row that is not imported, with its reason" }))
) {}
/** `HeldRow` as it is encoded. */
export declare namespace HeldRow {
  export interface Encoded {
    readonly id: RowKey.Encoded
    readonly line: number
    readonly reason: string
    readonly decidedBy: HeldBy.Encoded
  }
}
