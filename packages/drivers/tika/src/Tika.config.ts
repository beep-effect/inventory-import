/**
 * Configuration, engine names and environment keys of the Tika driver.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { PosInt } from "@beep/file-processing/PosInt/PosInt"
import { URLStr } from "@beep/schema/URL"

import { $I } from "./internal/identity.ts"

/**
 * Engine version reported by the Tika scaffold engine, which reads text formats without a Tika runtime.
 *
 * **Example** (Read the scaffold version)
 *
 * ```ts
 * import { TIKA_TEXT_SCAFFOLD_VERSION } from "@beep/tika/TikaConfig"
 *
 * TIKA_TEXT_SCAFFOLD_VERSION // => "text-scaffold/1"
 * ```
 *
 * @category constants
 */
export const TIKA_TEXT_SCAFFOLD_VERSION = "text-scaffold/1"

/**
 * Engine name reported by every Tika engine descriptor and operation error.
 *
 * **Example** (Read the engine name)
 *
 * ```ts
 * import { TIKA_ENGINE_NAME } from "@beep/tika/TikaConfig"
 *
 * TIKA_ENGINE_NAME // => "apache-tika"
 * ```
 *
 * @category constants
 */
export const TIKA_ENGINE_NAME = "apache-tika"

/**
 * Base URL a Tika Server listens on when nothing else is configured.
 *
 * **Example** (Read the default server URL)
 *
 * ```ts
 * import { TIKA_SERVER_URL } from "@beep/tika/TikaConfig"
 *
 * TIKA_SERVER_URL // => "http://localhost:9998"
 * ```
 *
 * @category constants
 */
export const TIKA_SERVER_URL = "http://localhost:9998"

/**
 * Environment variable naming the Tika Server base URL.
 *
 * **Example** (Read the variable name)
 *
 * ```ts
 * import { BEEP_TIKA_BASE_URL_ENV } from "@beep/tika/TikaConfig"
 *
 * BEEP_TIKA_BASE_URL_ENV // => "BEEP_TIKA_BASE_URL"
 * ```
 *
 * @category constants
 */
export const BEEP_TIKA_BASE_URL_ENV = "BEEP_TIKA_BASE_URL"

/**
 * Environment variable naming the per-file Tika Server timeout in milliseconds.
 *
 * **Example** (Read the variable name)
 *
 * ```ts
 * import { BEEP_TIKA_TIMEOUT_MILLIS_ENV } from "@beep/tika/TikaConfig"
 *
 * BEEP_TIKA_TIMEOUT_MILLIS_ENV // => "BEEP_TIKA_TIMEOUT_MILLIS"
 * ```
 *
 * @category constants
 */
export const BEEP_TIKA_TIMEOUT_MILLIS_ENV = "BEEP_TIKA_TIMEOUT_MILLIS"

/**
 * Environment variable naming the ceiling in bytes on one Tika Server response body.
 *
 * **Example** (Read the variable name)
 *
 * ```ts
 * import { BEEP_TIKA_MAX_OUTPUT_BYTES_ENV } from "@beep/tika/TikaConfig"
 *
 * BEEP_TIKA_MAX_OUTPUT_BYTES_ENV // => "BEEP_TIKA_MAX_OUTPUT_BYTES"
 * ```
 *
 * @category constants
 */
export const BEEP_TIKA_MAX_OUTPUT_BYTES_ENV = "BEEP_TIKA_MAX_OUTPUT_BYTES"

const defaultTimeoutMillis = 120_000
const trailingSlashPattern = /\/+$/u
const httpProtocols: ReadonlyArray<string> = ["http:", "https:"]

const parseUrl = O.liftThrowable((url: string) => new URL(url))

const hasHttpProtocol = (url: string): boolean =>
  pipe(
    parseUrl(url),
    O.exists((parsed) => A.contains(httpProtocols, parsed.protocol))
  )

const carriesQueryOrFragment = (url: string): boolean =>
  pipe(
    parseUrl(url),
    O.exists((parsed) => Str.isNonEmpty(parsed.search) || Str.isNonEmpty(parsed.hash))
  )

const TikaServerBaseUrl = URLStr.pipe(
  S.check(
    S.makeFilter((url: string) => (hasHttpProtocol(url) ? true : "must use the http or https scheme"), {
      title: "Tika Server Base URL Protocol",
      description:
        "Checks that the Tika Server base URL uses the http or https scheme: Tika Server is reached over HTTP, and an opaque URL such as `A:/` would not survive trailing-slash stripping unchanged."
    })
  ),
  S.check(
    S.makeFilter((url: string) => (carriesQueryOrFragment(url) ? "must not carry a query string or fragment" : true), {
      title: "Tika Server Base URL",
      description:
        "Checks that the Tika Server base URL carries no query string or fragment, which would swallow the endpoint path appended after it."
    })
  ),
  S.decode({
    decode: SchemaGetter.transform((url: URLStr) => URLStr.make(Str.replace(trailingSlashPattern, "")(url))),
    encode: SchemaGetter.passthrough()
  }),
  S.check(
    S.makeFilter((url: string) => (Str.endsWith("/")(url) ? "must not end with a trailing slash" : true), {
      title: "Tika Server Base URL Trailing Slash",
      description:
        "Checks that the normalized Tika Server base URL carries no trailing slash. It runs after the decode transform, so decoding strips the slash and passes, while `TikaServerEngineConfig.make`, which skips transformations, rejects it instead of producing `//rmeta/text`."
    })
  ),
  $I.annotate("TikaServerBaseUrl", {
    description:
      "Tika Server base URL: http(s) only, no trailing slash, no query string, and no fragment. Endpoint paths such as `/rmeta/text` are appended to it verbatim."
  })
)

const baseUrlDefault = URLStr.make(TIKA_SERVER_URL)
const timeoutMillisDefault = PosInt.make(defaultTimeoutMillis)

/**
 * Configuration for the Tika Server HTTP engine: base URL, per-file timeout, and output budget.
 *
 * **Details**
 *
 * The base URL defaults to `http://localhost:9998`, the timeout to two minutes, and the output budget to none.
 * Decoding strips trailing slashes from the base URL; `make`, which skips that transform, refuses them.
 *
 * **Example** (Take the defaults)
 *
 * ```ts
 * import { TikaServerEngineConfig } from "@beep/tika/TikaConfig"
 *
 * const config = TikaServerEngineConfig.make({})
 * config.baseUrl // => "http://localhost:9998"
 * config.timeoutMillis // => 120000
 * ```
 *
 * @see {@link TikaServerEngineConfig.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class TikaServerEngineConfig extends S.Opaque<TikaServerEngineConfig, { readonly brand: unique symbol }>()(
  S.Struct({
    baseUrl: TikaServerBaseUrl.pipe(
      S.withConstructorDefault(Effect.succeed(baseUrlDefault)),
      S.annotateKey({
        description:
          "Base URL of the Tika Server instance serving /version and /rmeta/text; trailing slashes are stripped and query strings or fragments are rejected."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed(baseUrlDefault))
    ),
    maxOutputBytes: S.OptionFromOptionalKey(PosInt).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({
        description:
          "Driver-level ceiling in bytes on the whole Tika Server response body, metadata included; absent means unbounded."
      })
    ),
    timeoutMillis: PosInt.pipe(
      S.withConstructorDefault(Effect.succeed(timeoutMillisDefault)),
      S.annotateKey({
        description: "Per-file Tika Server extraction timeout in milliseconds."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed(timeoutMillisDefault))
    )
  }).pipe(
    $I.annotate("TikaServerEngineConfig", {
      description: "Configuration for the Tika Server HTTP engine: base URL, per-file timeout, and output budget."
    })
  )
) {
  /**
   * Decode an encoded Tika Server engine configuration, applying its defaults and normalizing the base URL.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(TikaServerEngineConfig)
}

export declare namespace TikaServerEngineConfig {
  /**
   * Encoded representation of {@link TikaServerEngineConfig}.
   *
   * @see {@link TikaServerEngineConfig} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly baseUrl?: string
    readonly maxOutputBytes?: number
    readonly timeoutMillis?: number
  }
}
