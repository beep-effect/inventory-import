/**
 * Describes one step in an import run and who carried it out.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { FixSource } from "./FixSource.value.ts"

/**
 * Who took a step of the run: the reader, a rule or a model
 *
 * @see {@link ActivitySource.Encoded} for the input alternatives including `"Read"` and `"Rule"`
 * @see {@link FixSource} for the sources specific to fixes
 * @category models
 */
export const ActivitySource = LiteralKit(["Read", ...FixSource.literals]).pipe(
  $I.annotate("ActivitySource", { description: "Who took a step of the run: the reader, a rule or a model" })
)

export type ActivitySource = typeof ActivitySource.Type
export declare namespace ActivitySource {
  /**
   * The encoded value of `ActivitySource`, written out.
   *
   * @see {@link ActivitySource} for the schema that distinguishes the cases including `"Read"` and `"Rule"`
   * @category models
   */
  export type Encoded = "Read" | "Rule" | "Model"
}

/**
 * A step of the run, for the Activity drawer.
 *
 * @see {@link ActivityStep.Encoded} for fields such as `id` and `label`
 * @category models
 */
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
  }).pipe($I.annotate("ActivityStep", { description: "A step of the run, for the Activity drawer." }))
) {}

export declare namespace ActivityStep {
  /**
   * The encoded value of `ActivityStep`, written out.
   *
   * @see {@link ActivityStep} for the schema that checks fields such as `id` and `label`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly label: string
    readonly by: ActivitySource.Encoded
    readonly detail?: string
  }
}
