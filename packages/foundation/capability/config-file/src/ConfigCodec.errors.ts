/**
 * The codec contract every config format implements: `parse` text into a document and `stringify` a document back,
 * failing with a typed `ConfigCodecError` that names the codec and the operation.
 *
 * @packageDocumentation
 */

import type * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * Which direction of a codec failed.
 *
 * @see {@link ConfigCodecOperation.Encoded} for the input alternatives `"Parse"` and `"Stringify"`
 * @category models
 */
export const ConfigCodecOperation = LiteralKit(["Parse", "Stringify"]).pipe(
  $I.annotate("ConfigCodecOperation", { description: "Which direction of a codec failed." })
)

export type ConfigCodecOperation = typeof ConfigCodecOperation.Type

export declare namespace ConfigCodecOperation {
  /**
   * `ConfigCodecOperation` as it is encoded.
   *
   * @see {@link ConfigCodecOperation} for the schema that distinguishes the cases `"Parse"` and `"Stringify"`
   * @category models
   */
  export type Encoded = "Parse" | "Stringify"
}

/**
 * Where a cryptographic step failed.
 *
 * @see {@link CryptoPhase.Encoded} for the input alternatives including `"KeyDerivation"` and `"Encrypt"`
 * @category models
 */
export const CryptoPhase = LiteralKit(["KeyDerivation", "Encrypt", "Decrypt", "Encoding"]).pipe(
  $I.annotate("CryptoPhase", { description: "Where a cryptographic step failed." })
)

export type CryptoPhase = typeof CryptoPhase.Type

export declare namespace CryptoPhase {
  /**
   * `CryptoPhase` as it is encoded.
   *
   * @see {@link CryptoPhase} for the schema that distinguishes the cases including `"KeyDerivation"` and `"Encrypt"`
   * @category models
   */
  export type Encoded = "KeyDerivation" | "Encrypt" | "Decrypt" | "Encoding"
}

const operationWords = ConfigCodecOperation.match({
  Parse: () => "parse",
  Stringify: () => "stringify"
})

/**
 * Indicates that a codec failed to parse or stringify configuration content.
 *
 * **Details**
 *
 * The underlying failure is preserved structurally in `cause`; it is never stringified. Route on the
 * `"ConfigCodecError"` tag with `Effect.catchTag`.
 *
 * `path` names the offending file when the error came through `ConfigFile`, which is what makes a failure during
 * multi-candidate discovery reportable.
 *
 * `message` deliberately does not name the path: read `path` when you need it. A wrapper that renders its own message
 * almost always names the file too, so a message carrying the path would compose into a rendering that prints the same
 * file twice.
 *
 * **Example** (Inspect a parse failure)
 *
 * ```ts
 * import { ConfigCodecError } from "@beep/config-file/ConfigCodec"
 *
 * const error = ConfigCodecError.make({ codec: "json", operation: "Parse", cause: "invalid JSON", path: "/app/config.json" })
 * error.message // => "json parse failed"
 * ```
 *
 * @see {@link ConfigCodecError.Encoded} for fields such as `_tag` and `codec`
 * @category errors
 */
export class ConfigCodecError extends S.TaggedError<ConfigCodecError, { readonly brand: unique symbol }>(
  $I.id("ConfigCodecError")
)(
  "ConfigCodecError",
  {
    codec: S.String.pipe(S.annotateKey({ description: 'The codec that failed, e.g. `"json"`.' })),
    operation: ConfigCodecOperation.pipe(S.annotateKey({ description: "Which direction failed." })),
    cause: S.Defect().pipe(S.annotateKey({ description: "The underlying failure, preserved structurally." })),
    path: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The file the content came from, when a caller knew it." })
    )
  },
  {
    description: "Indicates that a codec failed to parse or stringify configuration content."
  }
) {
  static readonly is = S.is(ConfigCodecError)

  /**
   * Summarizes the codec and failed operation without repeating the file path.
   *
   * **Details**
   *
   * Read `path` separately when rendering the offending file alongside this summary.
   *
   * **Example** (Render the codec summary)
   *
   * ```ts
   * import { ConfigCodecError } from "@beep/config-file/ConfigCodec"
   *
   * const error = ConfigCodecError.make({ codec: "toml", operation: "Stringify", cause: "unsupported value" })
   * error.message // => "toml stringify failed"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return `${this.codec} ${operationWords(this.operation)} failed`
  }
}

export declare namespace ConfigCodecError {
  /**
   * `ConfigCodecError` as it is encoded.
   *
   * @see {@link ConfigCodecError} for the schema that checks fields such as `_tag` and `codec`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ConfigCodecError"
    readonly codec: string
    readonly operation: ConfigCodecOperation.Encoded
    readonly cause: S.Json
    readonly path?: string
  }
}

/**
 * A pluggable configuration file codec: how to turn file content into a value and back.
 *
 * **Details**
 *
 * `E` is the codec's error channel. It defaults to {@link ConfigCodecError}; decorator codecs such as `EncryptedCodec`
 * and `ConfigMigration.make` widen it rather than flattening their own failures into a string.
 *
 * The four built-in codecs, `JsonCodec`, `JsoncCodec`, `YamlCodec` and `TomlCodec`, are free-standing named exports,
 * one per module, and are deliberately never collected into a namespace object. Collecting them would make this module
 * a dispatch table: referencing it at all would reach every codec, and every codec would reach its parsing engine, so
 * importing the JSON codec alone would drag the JSONC, YAML and TOML engines into the bundle. Name the one codec you
 * use and a bundler drops the rest.
 *
 * @category models
 */
export interface ConfigCodec<E = ConfigCodecError> {
  /** The codec's name, e.g. `"json"`; recorded on {@link ConfigCodecError} and in events. */
  readonly name: string
  /** Turn file content into an unknown document. */
  readonly parse: (raw: string) => Effect.Effect<unknown, E>
  /** Turn a document back into file content. */
  readonly stringify: (value: unknown) => Effect.Effect<string, E>
}
