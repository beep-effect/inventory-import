/**
 * `ProblemKind`, as `ReviewRegion.schema.ts` and `internal/schema/vocabulary.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("ReviewRegion")

/** Amber for a choice only the person can make, red for a value that cannot be imported as it is. */
export const ProblemTone = LiteralKit(["Decision", "Blocker"]).pipe(
  $I.annoteSchema("ProblemTone", {
    description: "Amber for a choice only the person can make, red for a value that cannot be imported as it is."
  })
)

/** The decoded value of `ProblemTone`. */
export type ProblemTone = typeof ProblemTone.Type
/** The encoded value of `ProblemTone`, written out. */
export declare namespace ProblemTone {
  export type Encoded = "Decision" | "Blocker"
}

/** One reason a row can need the person. `label` is the tag in the Problem column: three words or fewer. */
export class ProblemKind extends S.Opaque<ProblemKind, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The kind's id, as a problem and a fix name it" })),
    label: S.String.pipe(S.annotateKey({ description: "The tag in the Problem column: three words or fewer" })),
    tone: ProblemTone.pipe(S.annotateKey({ description: "A decision (amber) or a blocker (red)" })),
    help: S.String.pipe(
      S.annotateKey({
        description:
          'One line under the kind\'s heading: what these rows need ("Each needs a cost before it can be imported.").'
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    fixable: S.Boolean.pipe(
      S.annotateKey({
        description:
          "`false` when nothing on this screen can settle a row of this kind (the item it names is not in the system " +
          "yet): such rows are counted apart from Needs you, under their own tab, with their reason and no answer to " +
          "press, and they never hold the import back. Every kind says which it is: a kind that left it out was once " +
          "counted as one the person can settle, so a forgotten flag put rows nobody could fix under Needs you."
      })
    )
  }).pipe($I.annoteSchema("ProblemKind", { description: "One reason a row can need the person" }))
) {}
/** `ProblemKind` as it is encoded. */
export declare namespace ProblemKind {
  export interface Encoded {
    readonly id: string
    readonly label: string
    readonly tone: ProblemTone.Encoded
    readonly help?: string
    readonly fixable: boolean
  }
}
