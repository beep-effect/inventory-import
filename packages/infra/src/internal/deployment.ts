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
import * as Str from "effect/String"

import { Email } from "@beep/schema/Email"

import type { NotGiven } from "../Stage.schema.ts"
import { SignUpSettingText } from "../Stage.schema.ts"
import { $I } from "./identity.ts"
import { NonBlankSecret } from "./secret.ts"

/**
 * A deploy flag as its variable holds it: `true` exactly when it is on, as `exactTrueOf` reads it back. It is the
 * encode of the flag's schema, so writing a flag cannot fail.
 *
 * @category formatting
 */
export const exactTrueText = (on: boolean): string => String(on)

/** A workflow's opt-in switch, enabled only by the exact string true. */
const ExactTrue = S.String.pipe(
  S.decodeTo(S.Boolean, SchemaTransformation.transform({ decode: (value) => value === "true", encode: exactTrueText })),
  $I.annotate("ExactTrue", { description: "An opt-in setting enabled only by the exact string true" })
)

/**
 * Read a deploy flag that defaults to false when absent.
 *
 * @category constructors
 */
export const exactTrueOf = (variable: string): Config.Config<boolean> =>
  Config.schema(ExactTrue, variable).pipe(Config.withDefault(false))

/**
 * Read a secret if it contains a non-whitespace character.
 *
 * @category constructors
 */
export const secretOf = (variable: string): Config.Config<O.Option<Redacted.Redacted<string>>> =>
  Config.Redacted(variable).pipe(
    Config.option,
    Config.map(O.filter((value) => value.pipe(Redacted.value, NonBlankSecret.is)))
  )

// Do not grant operator access for an incomplete mailbox or a list of operators.
const reviewRecipients = S.decodeUnknownOption(
  S.fromJsonString(
    S.Struct({
      // literal-case: the browser sends this exact production origin in the Origin header.
      origin: S.Literal("https://inventory.beep-effect.com"),
      from: Email,
      key: S.RedactedFromValue(NonBlankSecret),
      recipients: S.NonEmptyArray(Email)
    })
  )
)

/**
 * One production operator and a site-only sender. Preserve the original redacted mailbox in the binding.
 *
 * @category constants
 */
export const reviewSettings = Config.all({
  // Keep the deploy input distinct so Alchemy cannot pack the runtime AUTH_OPERATOR_EMAILS setting twice.
  operator: secretOf("REVIEW_OPERATOR_EMAIL").pipe(
    Config.map(O.flatMap((value) => value.pipe(Redacted.value, S.decodeOption(Email))))
  ),
  mail: secretOf("DEMO_MAIL").pipe(
    Config.map(O.filter((value) => value.pipe(Redacted.value, reviewRecipients, O.isSome)))
  )
}).pipe(Config.map((settings) => O.all(settings)))

/** The preview sender is optional. Publish both secrets together or leave mail off.
 * @category constants
 */
export const previewMailNames = ["AUTH_PREVIEW_RESEND_KEY", "AUTH_PREVIEW_FROM"] as const

/** Read neither half into a deployment without the other.
 * @category constants
 */
export const previewMailOf = Config.all({
  AUTH_PREVIEW_RESEND_KEY: secretOf(previewMailNames[0]),
  AUTH_PREVIEW_FROM: secretOf(previewMailNames[1])
}).pipe(Config.map((settings) => O.all(settings)))

/**
 * Read text if the setting contains any bytes.
 *
 * @category constructors
 */
export const textOf = (variable: string): Config.Config<O.Option<string>> =>
  Config.String(variable).pipe(Config.option, Config.map(O.flatMap(S.decodeOption(S.NonEmptyString))))

/**
 * Stages without a Discord application read neither setting. A blank or absent half disables the provider.
 *
 * @category constructors
 */
export const discordOf = (
  names: NotGiven | { readonly from: "Environment"; readonly id: string; readonly secret: string }
): Config.Config<O.Option<{ readonly id: string; readonly secret: Redacted.Redacted<string> }>> => {
  if (names.from === "Nowhere") return Config.succeed(O.none())
  return Config.all({
    id: textOf(names.id).pipe(Config.map(O.filter(NonBlankSecret.is))),
    secret: secretOf(names.secret)
  }).pipe(Config.map((settings) => O.all(settings)))
}

/** A redacted setting when it is set and holds any bytes; none when it is unset or empty. */
const presentRedacted = (
  setting: Config.Config<Redacted.Redacted<string>>
): Config.Config<O.Option<Redacted.Redacted<string>>> =>
  setting.pipe(Config.option, Config.map(O.filter((value) => value.pipe(Redacted.value, S.is(S.NonEmptyString)))))

/**
 * Read a secret if the setting contains any bytes, its bytes kept as given: the rule of `textOf`, for a value no log or
 * dashboard may show. Keeping it redacted makes the Worker bind it as `secret_text`.
 *
 * **Details**
 *
 * decision: 2026-11-30-the-invited-sign-up-emails-are-a-worker-secret
 *
 * @category constructors
 */
export const redactedTextOf = (variable: string): Config.Config<O.Option<Redacted.Redacted<string>>> =>
  presentRedacted(Config.Redacted(variable))

/**
 * Preserve the setting sent to the Worker, refusing malformed invitations before deployment.
 *
 * @category constructors
 */
export const signUpListOf = (variable: string): Config.Config<O.Option<Redacted.Redacted<string>>> =>
  presentRedacted(Config.schema(S.RedactedFromValue(SignUpSettingText), variable))

/**
 * Read text if the setting contains a non-whitespace character, its bytes kept as given.
 *
 * @category constructors
 */
export const nonBlankTextOf = (variable: string): Config.Config<O.Option<string>> =>
  Config.String(variable).pipe(Config.option, Config.map(O.filter(NonBlankSecret.is)))

/**
 * Interprets the CI setting for both the stack and its secret provider. An empty value, `false` or `0` selects a
 * workstation deployment. Every other nonempty value selects workflow mode.
 *
 * **Details**
 *
 * decision: 2026-12-01-settings-are-decoded-at-start-up-and-a-refusal-names-the-variable
 */
const Workflow = S.String.pipe(
  S.decodeTo(
    S.Boolean,
    SchemaTransformation.transform({
      decode: (value) => Str.isNonEmpty(value) && value !== "false" && value !== "0",
      encode: String
    })
  ),
  $I.annotate("Workflow", {
    description: "CI set to anything but nothing, false or 0: the deploy runs in a workflow"
  })
)

/**
 * Whether the deploy runs in a workflow (`CI`), false when it is not set.
 *
 * @category constants
 */
export const inWorkflow: Config.Config<boolean> = Config.schema(Workflow, "CI").pipe(Config.withDefault(false))

/** A Cloudflare account's id: 32 lower-case hex digits, as the dashboard shows it. */
const CloudflareAccountId = S.String.check(S.isPattern(/^[0-9a-f]{32}$/)).pipe(
  $I.annotate("CloudflareAccountId", { description: "A Cloudflare account's id: 32 lower-case hex digits" })
)

/**
 * Read a Cloudflare account's id: a missing or malformed one stops the deploy with a refusal naming the variable,
 * before it goes into a token's policy or a GitHub variable.
 *
 * @category constructors
 */
export const accountIdOf = (variable: string): Config.Config<string> => Config.schema(CloudflareAccountId, variable)

/** A GitHub login: letters, digits and single hyphens between them, 39 at most. */
const GitHubLogin = S.String.check(S.isPattern(/^[A-Za-z\d](?:[A-Za-z\d]|-(?=[A-Za-z\d])){0,38}$/)).pipe(
  $I.annotate("GitHubLogin", { description: "A GitHub login: letters, digits and single inner hyphens" })
)

/**
 * Read a GitHub login: a missing or malformed one stops the deploy with a refusal naming the variable.
 *
 * @category constructors
 */
export const loginOf = (variable: string): Config.Config<string> => Config.schema(GitHubLogin, variable)

/** Blank text, which reads as no address, or an address that parses as an `http` or `https` URL. */
const HttpAddressOrBlank = S.String.check(
  S.makeFilter(
    (text: string) =>
      !NonBlankSecret.is(text) ||
      O.exists(S.decodeOption(S.URLFromString)(text), (url) => url.protocol === "https:" || url.protocol === "http:"),
    { expected: "an http or https address" }
  )
).pipe($I.annotate("HttpAddressOrBlank", { description: "An http or https address, or blank text for none" }))

/**
 * Read an address if the setting contains a non-whitespace character, its bytes kept as given. A setting that holds
 * text but no `http` or `https` address (`cache.example`, with no scheme) stops the deploy with a refusal naming the
 * variable, instead of being written on as it is.
 *
 * @category constructors
 */
export const httpAddressOf = (variable: string): Config.Config<O.Option<string>> =>
  Config.schema(HttpAddressOrBlank, variable).pipe(Config.option, Config.map(O.filter(NonBlankSecret.is)))

/**
 * A refusal a person fixes by a setting or by the command they ran: each says what to do.
 *
 * @category models
 */
export interface Refusal {
  readonly _tag: string
  readonly message: string
}

/**
 * A stack's refusals as the one failure Alchemy takes from a stack, a `ConfigError`, handed over where the stack is
 * declared (`Alchemy.Stack`). Each refusal stays typed until then (an unknown stage, a missing setting, 1Password
 * refusing), and Alchemy prints its message whole, the refusal kept as the cause. A `ConfigError` passes unchanged.
 *
 * @category combinators
 */
export const refusalsAsConfig = <A, E extends Refusal, R>(
  effect: Effect.Effect<A, E | Config.ConfigError, R>
): Effect.Effect<A, Config.ConfigError, R> =>
  Effect.mapError(effect, (refusal) =>
    refusal instanceof Config.ConfigError
      ? refusal
      : new Config.ConfigError(new ConfigProvider.SourceError({ message: refusal.message, cause: refusal }))
  )
