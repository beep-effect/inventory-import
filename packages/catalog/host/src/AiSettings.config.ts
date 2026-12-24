/**
 * The model settings both Workers read: which model answers, what it falls back to, and the key.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "./internal/identity.ts"

/** Blank detection preserves the exact secret; only its presence is classified. */
const NonBlankKey = S.String.check(S.isPattern(/\S/)).pipe(
  $I.annotate("NonBlankKey", {
    description: "A model key containing at least one non-whitespace character."
  }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/** A model key kept exactly when present and treated as absent when blank */
const ModelKey = S.String.pipe(
  S.decodeTo(
    S.String.pipe(S.Redacted, S.Option),
    SchemaTransformation.transform({
      decode: (key: string): O.Option<Redacted.Redacted<string>> =>
        O.map(O.liftPredicate(key, NonBlankKey.is), (value) => Redacted.make(value)),
      // None writes no text: the key itself where there is one, an empty setting where there is none.
      encode: (key: O.Option<Redacted.Redacted<string>>): string =>
        key.pipe(O.toArray, A.map(Redacted.value), A.join(""))
    })
  ),
  $I.annotate("ModelKey", { description: "A model key kept exactly when present and treated as absent when blank" })
)

const aiEnabled = Config.Boolean("AI_ENABLED").pipe(Config.withDefault(true))

/** The fallback models: comma-separated ids, each trimmed, a blank entry left out. */
const FallbackModels = S.String.pipe(
  S.decodeTo(S.Array(S.Trim), { decode: SchemaGetter.split(), encode: SchemaGetter.transform(A.join(",")) }),
  S.decodeTo(S.Array(ModelId), SchemaTransformation.transform({ decode: A.filter(Str.isNonEmpty), encode: identity }))
).annotate({ description: "The models OpenRouter falls back to, in order." })

/**
 * The model settings. AI is on only when a key is set and `AI_ENABLED` is not false; otherwise every feature uses
 * its non-AI path and `/api/v1/system/status` says why.
 *
 * **Details**
 *
 * - `AI_ENABLED`: `true` or `false` (also yes/no, on/off, 1/0). Default `true`. `false` turns AI off, with a key set or not.
 * - `AI_MODEL`: the vendor/model id asked first (cloudflare.config.ts `env`). Required.
 * - `AI_FALLBACK_MODELS`: comma-separated vendor/model ids OpenRouter tries, in order, when the first fails
 *   (OpenRouter's `models` list). Default: none.
 * - `OPENROUTER_API_KEY`: secret. An OpenRouter key; it also reports what a call cost.
 *
 * @category constants
 */
export const aiSettings = Config.all({
  enabled: aiEnabled,
  model: Config.schema(S.Trim.check(S.isNonEmpty()).pipe(S.decodeTo(ModelId)), "AI_MODEL"),
  fallbackModels: Config.schema(FallbackModels, "AI_FALLBACK_MODELS").pipe(
    Config.withDefault<ReadonlyArray<ModelId>>([])
  ),
  openRouterKey: Config.schema(ModelKey, "OPENROUTER_API_KEY").pipe(
    Config.withDefault(O.none<Redacted.Redacted<string>>())
  )
})

/**
 * The scoring model's key and the Worker's shared AI switch.
 *
 * @see {@link aiSettings} for the switch shared with OpenRouter
 * @category constants
 */
export const deciderSettings = Config.all({
  enabled: aiEnabled,
  apiKey: Config.schema(ModelKey, "TYPESAFE_AI_API_KEY").pipe(Config.withDefault(O.none<Redacted.Redacted<string>>()))
})

/**
 * The bot token for team notices, stored as a redacted secret when set.
 *
 * **Details**
 *
 * An absent or whitespace-only token disables Discord delivery.
 *
 * @see {@link deciderSettings} for the same handling of a blank secret
 * @category constants
 */
export const discordBotToken = Config.schema(ModelKey, "DISCORD_BOT_TOKEN").pipe(
  Config.withDefault(O.none<Redacted.Redacted<string>>())
)

/**
 * The Resend key for import and membership notices, stored as a redacted secret when set.
 *
 * **Details**
 *
 * An absent or whitespace-only key turns the notices off: no recipient is looked up and nothing is sent.
 *
 * @see {@link discordBotToken} for the team channel's own switch
 * @category constants
 */
export const noticeKey = Config.schema(ModelKey, "NOTICE_RESEND_KEY").pipe(
  Config.withDefault(O.none<Redacted.Redacted<string>>())
)
