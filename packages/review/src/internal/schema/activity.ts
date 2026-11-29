/**
 * What the run did and was allowed to do, for the Activity drawer.
 * The review package's own: `ReviewRegion.schema.ts` hands these on under its own path.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $ReviewId } from "../identity.ts"
import { FixSource } from "./vocabulary.ts"

const $I = $ReviewId.create("ReviewRegion")

/** Who took a step of the run: the reader, a rule or a model. */
export const ActivitySource = LiteralKit(["read", ...FixSource.literals]).pipe(
  $I.annoteSchema("ActivitySource", { description: "Who took a step of the run: the reader, a rule or a model" })
)

/** The decoded value of `ActivitySource`. */
export type ActivitySource = typeof ActivitySource.Type
/** The encoded value of `ActivitySource`, written out. */
export declare namespace ActivitySource {
  export type Encoded = "read" | "rule" | "model"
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

/** A fact as label and value ("Model", "none"). */
export class Fact extends S.Opaque<Fact, { readonly brand: unique symbol }>()(
  S.Struct({
    label: S.String.pipe(S.annotateKey({ description: "What the fact is about" })),
    value: S.String.pipe(S.annotateKey({ description: "The fact" }))
  }).pipe($I.annoteSchema("Fact", { description: "A fact as label and value" }))
) {}

/** The encoded value of `Fact`, written out. */
export declare namespace Fact {
  export interface Encoded {
    readonly label: string
    readonly value: string
  }
}

/** What the run did and was allowed to do, for the Activity drawer. */
export class Activity extends S.Opaque<Activity, { readonly brand: unique symbol }>()(
  S.Struct({
    steps: S.Array(ActivityStep).pipe(S.annotateKey({ description: "The steps of the run, in order" })),
    allowed: S.Array(S.String).pipe(
      S.annotateKey({ description: "What the run was allowed to do, one short line each." })
    ),
    facts: S.Array(Fact).pipe(
      S.annotateKey({ description: "Facts as label and value: model, calls, cost, file, uploader." })
    )
  }).pipe($I.annoteSchema("Activity", { description: "What the run did and was allowed to do" }))
) {}

/** The encoded value of `Activity`, written out. */
export declare namespace Activity {
  export interface Encoded {
    readonly steps: ReadonlyArray<ActivityStep.Encoded>
    readonly allowed: ReadonlyArray<string>
    readonly facts: ReadonlyArray<Fact.Encoded>
  }
}
