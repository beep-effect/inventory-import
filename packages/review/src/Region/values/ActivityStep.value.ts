/**
 * `ActivityStep`, as `internal/schema/activity.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $ReviewId } from "../../internal/identity.ts"
import { FixSource } from "./FixSource.value.ts"

const $I = $ReviewId.create("ReviewRegion")

/** Who took a step of the run: the reader, a rule or a model. */
export const ActivitySource = LiteralKit(["Read", ...FixSource.literals]).pipe(
  $I.annoteSchema("ActivitySource", { description: "Who took a step of the run: the reader, a rule or a model" })
)

/** The decoded value of `ActivitySource`. */
export type ActivitySource = typeof ActivitySource.Type
/** The encoded value of `ActivitySource`, written out. */
export declare namespace ActivitySource {
  export type Encoded = "Read" | "Rule" | "Model"
}

/** A step of the run, for the Activity drawer. */
export class ActivityStep extends S.Opaque<ActivityStep, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The step's id" })),
    label: S.String.pipe(S.annotateKey({ description: "What was done, in the past tense" })),
    by: ActivitySource.pipe(S.annotateKey({ description: "Who did it" })),
    detail: S.String.pipe(
      S.annotateKey({ description: "A line more, when there is one" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annoteSchema("ActivityStep", { description: "A step of the run, for the Activity drawer." }))
) {}

/** The encoded value of `ActivityStep`, written out. */
export declare namespace ActivityStep {
  export interface Encoded {
    readonly id: string
    readonly label: string
    readonly by: ActivitySource.Encoded
    readonly detail?: string
  }
}
