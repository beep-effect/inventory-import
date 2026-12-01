/**
 * The deploying process's setting readers. Preserve the bytes of any supplied text or secret.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { NonBlankSecret } from "./Secret.ts"
import { $InfraId } from "./identity.ts"

const $I = $InfraId.create("Deployment")

/**
 * A deploy flag as its variable holds it: `true` exactly when it is on, as `exactTrueOf` reads it back. It is the
 * encode of the flag's schema, so writing a flag cannot fail.
 */
export const exactTrueText = (on: boolean): string => String(on)

/** A workflow's opt-in switch, enabled only by the exact string true. */
const ExactTrue = S.String.pipe(
  S.decodeTo(S.Boolean, SchemaTransformation.transform({ decode: (value) => value === "true", encode: exactTrueText })),
  $I.annoteSchema("ExactTrue", { description: "An opt-in setting enabled only by the exact string true" })
)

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

/** A refusal a person fixes by a setting or by the command they ran: each says what to do. */
export interface Refusal {
  readonly _tag: string
  readonly message: string
}

/**
 * A stack's refusals as the one failure Alchemy takes from a stack, a `ConfigError`, handed over where the stack is
 * declared (`Alchemy.Stack`). Each refusal stays typed until then (an unknown stage, a missing setting, 1Password
 * refusing), and Alchemy prints its message whole, the refusal kept as the cause. A `ConfigError` passes unchanged.
 */
export const refusalsAsConfig = <A, E extends Refusal, R>(
  effect: Effect.Effect<A, E | Config.ConfigError, R>
): Effect.Effect<A, Config.ConfigError, R> =>
  Effect.mapError(effect, (refusal) =>
    refusal instanceof Config.ConfigError
      ? refusal
      : new Config.ConfigError(new ConfigProvider.SourceError({ message: refusal.message, cause: refusal }))
  )
