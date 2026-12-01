/**
 * The deploying process's setting readers. Preserve the bytes of any supplied text or secret.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import type * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { NonBlankSecret } from "./Secret.ts"
import { $InfraId } from "./identity.ts"

const $I = $InfraId.create("Deployment")

/** A workflow's opt-in switch, enabled only by the exact string true. */
const ExactTrue = S.String.pipe(
  S.decodeTo(S.Boolean, SchemaTransformation.transform({ decode: (value) => value === "true", encode: String })),
  $I.annoteSchema("ExactTrue", { description: "An opt-in setting enabled only by the exact string true" })
)

/**
 * A deploy flag as its variable holds it: `true` exactly when it is on, as `exactTrueOf` reads it back. Encoding a
 * boolean to its text cannot fail, so a failure would be a defect.
 */
export const exactTrueText = (on: boolean): Effect.Effect<string> => S.encodeEffect(ExactTrue)(on).pipe(Effect.orDie)

/** Read a deploy flag that defaults to false when absent. */
export const exactTrueOf = (variable: string): Config.Config<boolean> =>
  Config.schema(ExactTrue, variable).pipe(Config.withDefault(false))

/** Read a secret if it contains a non-whitespace character. */
export const secretOf = (variable: string): Config.Config<O.Option<Redacted.Redacted<string>>> =>
  Config.Redacted(variable).pipe(
    Config.option,
    Config.map(O.filter((value) => value.pipe(Redacted.value, S.is(NonBlankSecret))))
  )

/** Read text if the setting contains any bytes. */
export const textOf = (variable: string): Config.Config<O.Option<string>> =>
  Config.String(variable).pipe(Config.option, Config.map(O.flatMap(S.decodeOption(S.NonEmptyString))))

/**
 * Read a secret if the setting contains any bytes, its bytes kept as given: the rule of `textOf`, for a value no log or
 * dashboard may show, so a Worker binds it as `secret_text` (Benjamin's decision of 2026-11-30, the invited emails).
 */
export const redactedTextOf = (variable: string): Config.Config<O.Option<Redacted.Redacted<string>>> =>
  Config.Redacted(variable).pipe(
    Config.option,
    Config.map(O.filter((value) => value.pipe(Redacted.value, S.is(S.NonEmptyString))))
  )

/** Read text if the setting contains a non-whitespace character, its bytes kept as given. */
export const nonBlankTextOf = (variable: string): Config.Config<O.Option<string>> =>
  Config.String(variable).pipe(Config.option, Config.map(O.filter(S.is(NonBlankSecret))))

/**
 * A rule's refusal as a stack's defect: a stack has one failure a person fixes by a setting, and a refused plan is
 * not one, so the deploy stops with the refusal printed whole.
 */
export const refusedDies = <A, E>(result: Result.Result<A, E>): Effect.Effect<A> =>
  result.pipe(Effect.fromResult, Effect.orDie)
